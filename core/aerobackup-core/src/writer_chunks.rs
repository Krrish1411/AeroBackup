use std::collections::HashMap;
use std::fs::File;
use std::io::{BufWriter, Read, Seek, SeekFrom, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use blake3::Hasher;
use fastcdc::v2020::StreamCDC;

use crate::archive_writer::{InputEntry, WriteOptions};
use crate::codec::{detect_codec, encode_chunk};
use crate::crypto::{encrypt_block, make_nonce, CryptoContext, DOMAIN_CHUNK};
use crate::error::{AeroError, AeroResult};
use crate::format::{ChunkLocation, CodecId};

const CDC_MIN: u32 = 64 * 1024;
const CDC_AVG: u32 = 256 * 1024;
const CDC_MAX: u32 = 1024 * 1024;
const MAX_JXL_SINGLE_FILE: u64 = 32 * 1024 * 1024; // 32 MiB covers 50MP/200MP camera JPEGs

pub(crate) struct WriterState {
    pub cursor_offset: u64,
    pub chunk_map: HashMap<[u8; 32], ChunkLocation>,
    pub next_chunk_index: u64,
    pub total_original_bytes: u64,
    pub total_stored_bytes: u64,
    pub dedup_saved_bytes: u64,
    pub jxl_saved_bytes: u64,
    pub has_jxl_chunks: bool,
    pub processed_bytes: u64,
    pub last_emit: Instant,
}

impl WriterState {
    pub fn new(start_offset: u64) -> Self {
        Self {
            cursor_offset: start_offset,
            chunk_map: HashMap::new(),
            next_chunk_index: 0,
            total_original_bytes: 0,
            total_stored_bytes: 0,
            dedup_saved_bytes: 0,
            jxl_saved_bytes: 0,
            has_jxl_chunks: false,
            processed_bytes: 0,
            last_emit: Instant::now(),
        }
    }
}

fn is_jpeg_ext(path: &str) -> bool {
    Path::new(path)
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| {
            let lower = s.to_ascii_lowercase();
            lower == "jpg" || lower == "jpeg"
        })
        .unwrap_or(false)
}

pub(crate) fn file_mtime_ms(path: &Path) -> u64 {
    std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or_else(|| {
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0)
        })
}

pub(crate) fn write_chunk_frame(
    writer: &mut BufWriter<File>,
    state: &mut WriterState,
    raw: &[u8],
    codec: CodecId,
    level: i32,
    dict: Option<&[u8]>,
    crypto: Option<&CryptoContext>,
) -> AeroResult<String> {
    let raw_hash: [u8; 32] = blake3::hash(raw).into();
    let hash_hex = blake3::Hash::from_bytes(raw_hash).to_hex().to_string();

    if state.chunk_map.contains_key(&raw_hash) {
        state.dedup_saved_bytes = state.dedup_saved_bytes.saturating_add(raw.len() as u64);
        return Ok(hash_hex);
    }

    let (used_codec, compressed) = encode_chunk(codec, raw, level, dict)?;
    if used_codec == CodecId::JxlLosslessJpeg {
        state.has_jxl_chunks = true;
        state.jxl_saved_bytes = state
            .jxl_saved_bytes
            .saturating_add(raw.len().saturating_sub(compressed.len()) as u64);
    }

    let chunk_index = state.next_chunk_index;
    state.next_chunk_index = state.next_chunk_index.saturating_add(1);
    let stored = match crypto {
        Some(ctx) => {
            let nonce = make_nonce(&ctx.header.nonce_prefix, DOMAIN_CHUNK, chunk_index);
            encrypt_block(&ctx.key, &nonce, &raw_hash, &compressed)?
        }
        None => compressed,
    };

    let frame_offset = state.cursor_offset;
    let raw_len = u32::try_from(raw.len())
        .map_err(|_| AeroError::InvalidArgument("chunk exceeds u32 max".to_string()))?;
    let stored_len = u32::try_from(stored.len())
        .map_err(|_| AeroError::InvalidArgument("stored chunk exceeds u32 max".to_string()))?;

    writer.write_all(&[used_codec as u8])?;
    writer.write_all(&raw_len.to_le_bytes())?;
    writer.write_all(&stored_len.to_le_bytes())?;
    writer.write_all(&stored)?;

    let frame_bytes = 9u64.saturating_add(stored.len() as u64);
    state.cursor_offset = state.cursor_offset.saturating_add(frame_bytes);
    state.total_stored_bytes = state.total_stored_bytes.saturating_add(stored.len() as u64);

    state.chunk_map.insert(
        raw_hash,
        ChunkLocation {
            hash: raw_hash,
            offset: frame_offset,
            stored_len,
            raw_len,
            codec: used_codec as u8,
            chunk_index,
        },
    );

    Ok(hash_hex)
}

pub(crate) fn write_compressed_block(
    writer: &mut BufWriter<File>,
    raw_json: &[u8],
    level: i32,
    crypto: Option<&CryptoContext>,
    domain: u8,
    aad: &[u8],
) -> AeroResult<(Vec<u8>, u32)> {
    let compressed = zstd::bulk::compress(raw_json, level.clamp(1, 22))
        .map_err(|e| AeroError::CodecError(format!("metadata compress failed: {e}")))?;
    let payload = match crypto {
        Some(ctx) => encrypt_block(
            &ctx.key,
            &make_nonce(&ctx.header.nonce_prefix, domain, 0),
            aad,
            &compressed,
        )?,
        None => compressed,
    };
    let stored_len = u32::try_from(payload.len())
        .map_err(|_| AeroError::InvalidArgument("metadata block exceeds u32 max".to_string()))?;
    writer.write_all(&stored_len.to_le_bytes())?;
    writer.write_all(&payload)?;
    Ok((payload, stored_len))
}

pub(crate) fn stream_entry(
    writer: &mut BufWriter<File>,
    state: &mut WriterState,
    entry: &InputEntry,
    options: &WriteOptions,
    dict: Option<&[u8]>,
    crypto: Option<&CryptoContext>,
    cancel: &AtomicBool,
) -> AeroResult<(u64, String, Vec<String>)> {
    if cancel.load(Ordering::Relaxed) {
        return Err(AeroError::Cancelled);
    }

    let mut file = File::open(&entry.source_path)?;
    let file_len = file.metadata()?.len();
    let mut file_hasher = Hasher::new();
    let mut chunk_hashes = Vec::new();

    if options.enable_lossless_jxl
        && file_len <= MAX_JXL_SINGLE_FILE
        && is_jpeg_ext(&entry.archive_path)
    {
        let mut buf = Vec::with_capacity(file_len as usize);
        file.read_to_end(&mut buf)?;
        file_hasher.update(&buf);
        let codec = detect_codec(
            &entry.archive_path,
            &buf,
            buf.len(),
            dict.is_some(),
            options.enable_lossless_jxl,
        );
        let hash_hex = write_chunk_frame(
            writer,
            state,
            &buf,
            codec,
            options.compression_level,
            dict,
            crypto,
        )?;
        chunk_hashes.push(hash_hex);
        state.processed_bytes = state.processed_bytes.saturating_add(buf.len() as u64);
        state.total_original_bytes = state.total_original_bytes.saturating_add(buf.len() as u64);
        return Ok((
            file_len,
            file_hasher.finalize().to_hex().to_string(),
            chunk_hashes,
        ));
    }

    let mut head = [0u8; 16];
    let head_read = file.read(&mut head)?;
    file.seek(SeekFrom::Start(0))?;
    let codec = detect_codec(
        &entry.archive_path,
        &head[..head_read],
        usize::try_from(file_len).unwrap_or(usize::MAX),
        dict.is_some(),
        false,
    );

    let chunker = StreamCDC::new(file, CDC_MIN, CDC_AVG, CDC_MAX);
    for chunk_res in chunker {
        if cancel.load(Ordering::Relaxed) {
            return Err(AeroError::Cancelled);
        }
        let chunk = chunk_res.map_err(|e| AeroError::CodecError(format!("cdc error: {e}")))?;
        file_hasher.update(&chunk.data);
        let hash_hex = write_chunk_frame(
            writer,
            state,
            &chunk.data,
            codec,
            options.compression_level,
            dict,
            crypto,
        )?;
        chunk_hashes.push(hash_hex);
        state.processed_bytes = state
            .processed_bytes
            .saturating_add(chunk.data.len() as u64);
        state.total_original_bytes = state
            .total_original_bytes
            .saturating_add(chunk.data.len() as u64);
    }

    Ok((
        file_len,
        file_hasher.finalize().to_hex().to_string(),
        chunk_hashes,
    ))
}
