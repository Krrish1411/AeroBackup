use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use blake3::Hasher;
use serde::{Deserialize, Serialize};

use crate::archive_writer::ProgressUpdate;
use crate::codec::decode_chunk;
use crate::crypto::{
    decrypt_block, make_nonce, CryptoContext, CryptoHeader, CRYPTO_HEADER_LEN, DOMAIN_CHUNK,
    DOMAIN_INDEX, DOMAIN_MANIFEST,
};
use crate::error::{AeroError, AeroResult};
use crate::format::{
    ArchiveFooter, ArchiveHeader, ArchiveManifest, ChunkLocation, CodecId, FLAG_ENCRYPTED_CHACHA20,
    FOOTER_LEN, HEADER_LEN,
};

pub use crate::archive_extract::extract_entries;

const PROGRESS_INTERVAL: Duration = Duration::from_millis(120);
const MAX_META_BLOCK_BYTES: usize = 16 * 1024 * 1024; // 16 MB cap for index/manifest
const MAX_CHUNK_BYTES: usize = 12 * 1024 * 1024; // 12 MB cap per chunk frame
const MAX_DICT_BYTES: usize = 1024 * 1024; // 1 MB cap for Zstd dictionary

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VerifyReport {
    pub verified_chunks: u64,
    pub verified_entries: u64,
    pub total_bytes: u64,
    pub ok: bool,
}

pub(crate) struct OpenedArchive {
    pub file: File,
    pub manifest: ArchiveManifest,
    pub chunk_map: HashMap<String, ChunkLocation>,
    pub dict: Option<Vec<u8>>,
    pub crypto: Option<CryptoContext>,
}

fn read_compressed_block(
    file: &mut File,
    offset: u64,
    file_len: u64,
    crypto: Option<&CryptoContext>,
    domain: u8,
    aad: &[u8],
) -> AeroResult<(Vec<u8>, Vec<u8>)> {
    if offset.checked_add(4).is_none_or(|end| end > file_len) {
        return Err(AeroError::CorruptFooter);
    }
    file.seek(SeekFrom::Start(offset))?;
    let mut len_buf = [0u8; 4];
    file.read_exact(&mut len_buf)?;
    let stored_len = u32::from_le_bytes(len_buf) as usize;
    if stored_len > MAX_META_BLOCK_BYTES
        || offset.saturating_add(4).saturating_add(stored_len as u64) > file_len
    {
        return Err(AeroError::CorruptFooter);
    }
    let mut on_disk = vec![0u8; stored_len];
    file.read_exact(&mut on_disk)?;
    let compressed = match crypto {
        Some(ctx) => decrypt_block(
            &ctx.key,
            &make_nonce(&ctx.header.nonce_prefix, domain, 0),
            aad,
            &on_disk,
        )?,
        None => on_disk.clone(),
    };
    let decompressed = zstd::stream::decode_all(compressed.as_slice())
        .map_err(|e| AeroError::CodecError(format!("metadata decompress failed: {e}")))?;
    Ok((on_disk, decompressed))
}

pub(crate) fn open_and_validate(path: &str, passphrase: Option<&str>) -> AeroResult<OpenedArchive> {
    let mut file = File::open(path)?;
    let file_len = file.metadata()?.len();
    if file_len < (HEADER_LEN + FOOTER_LEN) as u64 {
        return Err(AeroError::CorruptFooter);
    }

    let mut header_bytes = [0u8; HEADER_LEN];
    file.read_exact(&mut header_bytes)?;
    let header = ArchiveHeader::from_bytes(&header_bytes)?;

    let crypto = if (header.flags & FLAG_ENCRYPTED_CHACHA20) != 0 {
        let pw = passphrase
            .filter(|s| !s.is_empty())
            .ok_or(AeroError::PassphraseRequired)?;
        if file_len < (HEADER_LEN + CRYPTO_HEADER_LEN + FOOTER_LEN) as u64 {
            return Err(AeroError::CorruptFooter);
        }
        let mut ch_bytes = [0u8; CRYPTO_HEADER_LEN];
        file.read_exact(&mut ch_bytes)?;
        Some(CryptoContext::from_header(
            pw,
            CryptoHeader::from_bytes(&ch_bytes),
        )?)
    } else {
        None
    };

    file.seek(SeekFrom::Start(file_len - FOOTER_LEN as u64))?;
    let mut footer_bytes = [0u8; FOOTER_LEN];
    file.read_exact(&mut footer_bytes)?;
    let footer = ArchiveFooter::from_bytes(&footer_bytes)?;

    if header.chunk_index_offset != footer.chunk_index_offset
        || header.manifest_offset != footer.manifest_offset
    {
        return Err(AeroError::CorruptFooter);
    }

    let (index_on_disk, index_raw) = read_compressed_block(
        &mut file,
        header.chunk_index_offset,
        file_len,
        crypto.as_ref(),
        DOMAIN_INDEX,
        b"index",
    )?;
    let (manifest_on_disk, manifest_raw) = read_compressed_block(
        &mut file,
        header.manifest_offset,
        file_len,
        crypto.as_ref(),
        DOMAIN_MANIFEST,
        b"manifest",
    )?;

    let mut footer_hasher = Hasher::new();
    footer_hasher.update(&header_bytes);
    if let Some(ref ctx) = crypto {
        footer_hasher.update(&ctx.header.to_bytes());
    }
    footer_hasher.update(&index_on_disk);
    footer_hasher.update(&manifest_on_disk);
    let computed = footer_hasher.finalize();
    if computed.as_bytes()[..24] != footer.footer_blake3 {
        return Err(AeroError::ChecksumMismatch {
            context: "archive footer".to_string(),
        });
    }

    let chunks: Vec<ChunkLocation> = serde_json::from_slice(&index_raw)?;
    let mut chunk_map = HashMap::with_capacity(chunks.len());
    for loc in chunks {
        let hex = blake3::Hash::from_bytes(loc.hash).to_hex().to_string();
        chunk_map.insert(hex, loc);
    }
    let manifest: ArchiveManifest = serde_json::from_slice(&manifest_raw)?;

    let dict = if header.dict_len > 0 {
        if header.dict_len as usize > MAX_DICT_BYTES
            || header.dict_offset.saturating_add(header.dict_len as u64) > file_len
        {
            return Err(AeroError::CorruptFooter);
        }
        file.seek(SeekFrom::Start(header.dict_offset))?;
        let mut dict_buf = vec![0u8; header.dict_len as usize];
        file.read_exact(&mut dict_buf)?;
        match crypto {
            Some(ref ctx) => Some(decrypt_block(
                &ctx.key,
                &make_nonce(&ctx.header.nonce_prefix, DOMAIN_INDEX, 1),
                b"dict",
                &dict_buf,
            )?),
            None => Some(dict_buf),
        }
    } else {
        None
    };

    Ok(OpenedArchive {
        file,
        manifest,
        chunk_map,
        dict,
        crypto,
    })
}

pub(crate) fn read_and_decode_chunk(
    file: &mut File,
    loc: &ChunkLocation,
    dict: Option<&[u8]>,
    crypto: Option<&CryptoContext>,
) -> AeroResult<Vec<u8>> {
    if loc.stored_len as usize > MAX_CHUNK_BYTES || loc.raw_len as usize > MAX_CHUNK_BYTES {
        return Err(AeroError::CodecError(format!(
            "chunk exceeds safety limit at offset {}",
            loc.offset
        )));
    }
    // Chunk frame layout: codec (1B) + raw_len (4B) + stored_len (4B) + payload
    file.seek(SeekFrom::Start(loc.offset.saturating_add(9)))?;
    let mut stored = vec![0u8; loc.stored_len as usize];
    file.read_exact(&mut stored)?;
    let compressed = match crypto {
        Some(ctx) => {
            let nonce = make_nonce(&ctx.header.nonce_prefix, DOMAIN_CHUNK, loc.chunk_index);
            decrypt_block(&ctx.key, &nonce, &loc.hash, &stored)?
        }
        None => stored,
    };
    let codec = CodecId::try_from(loc.codec)?;
    let raw = decode_chunk(codec, &compressed, loc.raw_len as usize, dict)?;
    let actual_hash: [u8; 32] = blake3::hash(&raw).into();
    if actual_hash != loc.hash {
        return Err(AeroError::ChecksumMismatch {
            context: format!("chunk at offset {}", loc.offset),
        });
    }
    Ok(raw)
}

/// Safely joins an untrusted `archive_path` under `dest_dir`, rejecting traversal attacks.
pub fn safe_join_dest(dest_dir: &Path, archive_path: &str) -> AeroResult<PathBuf> {
    if archive_path.is_empty() || archive_path.starts_with('/') || archive_path.starts_with('\\') {
        return Err(AeroError::InvalidArgument(format!(
            "unsafe absolute archive path: {archive_path}"
        )));
    }
    let bytes = archive_path.as_bytes();
    if bytes.len() >= 2 && bytes[1] == b':' {
        return Err(AeroError::InvalidArgument(format!(
            "unsafe drive-prefixed archive path: {archive_path}"
        )));
    }

    let mut clean = PathBuf::from(dest_dir);
    let mut saw_normal = false;
    for comp in Path::new(archive_path).components() {
        match comp {
            Component::Normal(part) => {
                clean.push(part);
                saw_normal = true;
            }
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(AeroError::InvalidArgument(format!(
                    "path traversal rejected: {archive_path}"
                )));
            }
        }
    }

    if !saw_normal {
        return Err(AeroError::InvalidArgument(format!(
            "empty normalized archive path: {archive_path}"
        )));
    }
    Ok(clean)
}

/// Instant footer-seek manifest inspection (`< 15 ms` on multi-GB archives).
pub fn inspect_archive(path: &str, passphrase: Option<&str>) -> AeroResult<ArchiveManifest> {
    let opened = open_and_validate(path, passphrase)?;
    Ok(opened.manifest)
}

/// Cryptographically verifies every unique chunk and manifest reference.
pub fn verify_archive(
    path: &str,
    passphrase: Option<&str>,
    cancel: &AtomicBool,
    mut on_progress: impl FnMut(ProgressUpdate),
) -> AeroResult<VerifyReport> {
    let mut opened = open_and_validate(path, passphrase)?;
    let total_bytes = opened.manifest.total_original_bytes;
    let mut processed = 0u64;
    let mut verified_chunks = 0u64;
    let mut last_emit = Instant::now();

    let locs: Vec<ChunkLocation> = opened.chunk_map.values().cloned().collect();
    for loc in &locs {
        if cancel.load(Ordering::Relaxed) {
            return Err(AeroError::Cancelled);
        }
        let raw = read_and_decode_chunk(
            &mut opened.file,
            loc,
            opened.dict.as_deref(),
            opened.crypto.as_ref(),
        )?;
        processed = processed.saturating_add(raw.len() as u64);
        verified_chunks = verified_chunks.saturating_add(1);
        if last_emit.elapsed() >= PROGRESS_INTERVAL || verified_chunks == locs.len() as u64 {
            last_emit = Instant::now();
            on_progress(ProgressUpdate {
                stage: "verifying".to_string(),
                current_item: format!("chunk {verified_chunks}/{}", locs.len()),
                processed_bytes: processed,
                total_bytes,
                stored_bytes: opened.manifest.total_stored_bytes,
            });
        }
    }

    for entry in &opened.manifest.entries {
        if cancel.load(Ordering::Relaxed) {
            return Err(AeroError::Cancelled);
        }
        for hash_hex in &entry.chunk_hashes_hex {
            if !opened.chunk_map.contains_key(hash_hex) {
                return Err(AeroError::ChecksumMismatch {
                    context: format!("missing chunk {hash_hex} for {}", entry.archive_path),
                });
            }
        }
    }

    Ok(VerifyReport {
        verified_chunks,
        verified_entries: opened.manifest.entries.len() as u64,
        total_bytes,
        ok: true,
    })
}
