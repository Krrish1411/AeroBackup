use std::fs::{self, File};
use std::io::{BufWriter, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use blake3::Hasher;
use serde::{Deserialize, Serialize};

use crate::codec::train_metadata_dict;
use crate::crypto::{
    encrypt_block, make_nonce, CryptoContext, CRYPTO_HEADER_LEN, DOMAIN_INDEX, DOMAIN_MANIFEST,
};
use crate::error::{AeroError, AeroResult};
use crate::format::{
    ArchiveFooter, ArchiveHeader, ArchiveManifest, ChunkLocation, ManifestEntry,
    FLAG_ENCRYPTED_CHACHA20, FLAG_HAS_JXL, FLAG_HAS_ZSTD_DICT, HEADER_LEN,
};
use crate::writer_chunks::{
    file_mtime_ms, stream_entry, write_compressed_block, WriterState,
};

const IO_BUF_CAPACITY: usize = 64 * 1024;
const DICT_SAMPLE_MAX_BYTES: u64 = 64 * 1024;
const MIN_DICT_SAMPLES: usize = 8;
const PROGRESS_INTERVAL: Duration = Duration::from_millis(120);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InputEntry {
    pub source_path: String,
    pub archive_path: String,
    pub category: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WriteOptions {
    pub compression_level: i32,
    pub enable_lossless_jxl: bool,
    pub device_model: String,
    pub android_sdk: u32,
    pub tier_used: u8,
    pub app_version: String,
    #[serde(default)]
    pub passphrase: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProgressUpdate {
    pub stage: String,
    pub current_item: String,
    pub processed_bytes: u64,
    pub total_bytes: u64,
    pub stored_bytes: u64,
}

fn is_dict_category(category: &str) -> bool {
    matches!(category, "sms" | "calls" | "contacts" | "app_blueprint")
}

fn collect_dict_samples(entries: &[InputEntry]) -> Vec<Vec<u8>> {
    let mut samples = Vec::new();
    for entry in entries {
        if !is_dict_category(&entry.category) {
            continue;
        }
        let Ok(meta) = fs::metadata(&entry.source_path) else {
            continue;
        };
        if meta.len() == 0 || meta.len() > DICT_SAMPLE_MAX_BYTES {
            continue;
        }
        if let Ok(mut f) = File::open(&entry.source_path) {
            let mut buf = Vec::with_capacity(meta.len() as usize);
            if f.read_to_end(&mut buf).is_ok() {
                samples.push(buf);
            }
        }
        if samples.len() >= 32 {
            break;
        }
    }
    samples
}

fn now_unix_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn cleanup_tmp(tmp_path: &Path) {
    let _ = fs::remove_file(tmp_path);
}

/// Streams input files into a deduplicated `.aerobackup` v1 archive with atomic rename.
pub fn create_archive(
    entries: &[InputEntry],
    output_path: &str,
    options: &WriteOptions,
    cancel: &AtomicBool,
    mut on_progress: impl FnMut(ProgressUpdate),
) -> AeroResult<ArchiveManifest> {
    if cancel.load(Ordering::Relaxed) {
        return Err(AeroError::Cancelled);
    }

    let tmp_path = PathBuf::from(format!("{output_path}.tmp"));
    let total_bytes: u64 = entries
        .iter()
        .filter_map(|e| fs::metadata(&e.source_path).ok().map(|m| m.len()))
        .sum();

    let file = File::create(&tmp_path)?;
    let mut writer = BufWriter::with_capacity(IO_BUF_CAPACITY, file);

    let crypto = CryptoContext::from_opt_passphrase(options.passphrase.as_deref())?;
    let created_unix_ms = now_unix_ms();
    let placeholder_header = ArchiveHeader::new(0, created_unix_ms);
    writer.write_all(&placeholder_header.to_bytes())?;
    let mut offset = HEADER_LEN as u64;
    if let Some(ref ctx) = crypto {
        writer.write_all(&ctx.header.to_bytes())?;
        offset = offset.saturating_add(CRYPTO_HEADER_LEN as u64);
    }

    let dict_samples = collect_dict_samples(entries);
    let dict_bytes = if dict_samples.len() >= MIN_DICT_SAMPLES {
        let refs: Vec<&[u8]> = dict_samples.iter().map(|s| s.as_slice()).collect();
        train_metadata_dict(&refs)
    } else {
        None
    };

    let mut dict_offset = 0u64;
    let mut dict_len = 0u32;
    if let Some(ref db) = dict_bytes {
        let stored_dict = match crypto {
            Some(ref ctx) => encrypt_block(
                &ctx.key,
                &make_nonce(&ctx.header.nonce_prefix, DOMAIN_INDEX, 1),
                b"dict",
                db,
            )?,
            None => db.clone(),
        };
        dict_offset = offset;
        dict_len = u32::try_from(stored_dict.len())
            .map_err(|_| AeroError::InvalidArgument("dictionary exceeds u32 max".to_string()))?;
        writer.write_all(&stored_dict)?;
        offset = offset.saturating_add(stored_dict.len() as u64);
    }

    let mut state = WriterState::new(offset);
    let mut manifest_entries = Vec::with_capacity(entries.len());

    let result: AeroResult<ArchiveManifest> = (|| {
        for entry in entries {
            if cancel.load(Ordering::Relaxed) {
                return Err(AeroError::Cancelled);
            }
            let (orig_size, file_blake3_hex, chunk_hashes_hex) = stream_entry(
                &mut writer,
                &mut state,
                entry,
                options,
                dict_bytes.as_deref(),
                crypto.as_ref(),
                cancel,
            )?;

            manifest_entries.push(ManifestEntry {
                archive_path: entry.archive_path.clone(),
                category: entry.category.clone(),
                original_size: orig_size,
                mtime_ms: file_mtime_ms(Path::new(&entry.source_path)),
                file_blake3_hex,
                chunk_hashes_hex,
            });

            if state.last_emit.elapsed() >= PROGRESS_INTERVAL
                || state.processed_bytes >= total_bytes
            {
                state.last_emit = Instant::now();
                on_progress(ProgressUpdate {
                    stage: "packing".to_string(),
                    current_item: entry.archive_path.clone(),
                    processed_bytes: state.processed_bytes,
                    total_bytes,
                    stored_bytes: state.total_stored_bytes,
                });
            }
        }

        let chunk_index_offset = state.cursor_offset;
        let index_list: Vec<ChunkLocation> = state.chunk_map.values().cloned().collect();
        let index_json = serde_json::to_vec(&index_list)?;
        let (index_compressed, index_stored_len) = write_compressed_block(
            &mut writer,
            &index_json,
            options.compression_level,
            crypto.as_ref(),
            DOMAIN_INDEX,
            b"index",
        )?;
        let manifest_offset = chunk_index_offset
            .saturating_add(4)
            .saturating_add(index_stored_len as u64);

        let manifest = ArchiveManifest {
            archive_id: format!("abk-{created_unix_ms}"),
            created_unix_ms,
            app_version: options.app_version.clone(),
            device_model: options.device_model.clone(),
            android_sdk: options.android_sdk,
            tier_used: options.tier_used,
            total_original_bytes: state.total_original_bytes,
            total_stored_bytes: state.total_stored_bytes,
            dedup_saved_bytes: state.dedup_saved_bytes,
            jxl_saved_bytes: state.jxl_saved_bytes,
            entry_count: manifest_entries.len() as u64,
            entries: manifest_entries,
        };

        let manifest_json = serde_json::to_vec(&manifest)?;
        let (manifest_compressed, manifest_stored_len) = write_compressed_block(
            &mut writer,
            &manifest_json,
            options.compression_level,
            crypto.as_ref(),
            DOMAIN_MANIFEST,
            b"manifest",
        )?;

        let mut flags = 0u32;
        if state.has_jxl_chunks {
            flags |= FLAG_HAS_JXL;
        }
        if dict_bytes.is_some() {
            flags |= FLAG_HAS_ZSTD_DICT;
        }
        if crypto.is_some() {
            flags |= FLAG_ENCRYPTED_CHACHA20;
        }

        let mut final_header = ArchiveHeader::new(flags, created_unix_ms);
        final_header.dict_offset = dict_offset;
        final_header.dict_len = dict_len;
        final_header.chunk_index_offset = chunk_index_offset;
        final_header.manifest_offset = manifest_offset;
        let header_bytes = final_header.to_bytes();

        writer.seek(SeekFrom::Start(0))?;
        writer.write_all(&header_bytes)?;
        writer.seek(SeekFrom::End(0))?;

        let mut footer_hasher = Hasher::new();
        footer_hasher.update(&header_bytes);
        if let Some(ref ctx) = crypto {
            footer_hasher.update(&ctx.header.to_bytes());
        }
        footer_hasher.update(&index_compressed);
        footer_hasher.update(&manifest_compressed);
        let full_hash = footer_hasher.finalize();
        let mut footer_blake3 = [0u8; 24];
        footer_blake3.copy_from_slice(&full_hash.as_bytes()[..24]);

        let footer = ArchiveFooter {
            chunk_index_offset,
            manifest_offset,
            manifest_stored_len,
            footer_blake3,
        };
        writer.write_all(&footer.to_bytes())?;
        writer.flush()?;
        writer.get_ref().sync_all()?;
        Ok(manifest)
    })();

    drop(writer);
    match result {
        Ok(manifest) => {
            fs::rename(&tmp_path, output_path)?;
            Ok(manifest)
        }
        Err(err) => {
            cleanup_tmp(&tmp_path);
            Err(err)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dedup_writer_skips_duplicate_payloads_and_writes_footer() -> AeroResult<()> {
        let dir = std::env::temp_dir().join(format!("aerobackup_w_test_{}", now_unix_ms()));
        fs::create_dir_all(&dir)?;
        let payload = b"AeroBackup duplicate chunk verification line!\n".repeat(4096);
        let f1 = dir.join("doc1.txt");
        let f2 = dir.join("doc2.txt");
        fs::write(&f1, &payload)?;
        fs::write(&f2, &payload)?;

        let out = dir.join("test.aerobackup");
        let entries = vec![
            InputEntry {
                source_path: f1.to_string_lossy().to_string(),
                archive_path: "docs/doc1.txt".to_string(),
                category: "docs".to_string(),
            },
            InputEntry {
                source_path: f2.to_string_lossy().to_string(),
                archive_path: "docs/doc2.txt".to_string(),
                category: "docs".to_string(),
            },
        ];
        let options = WriteOptions {
            compression_level: 6,
            enable_lossless_jxl: false,
            device_model: "Test".to_string(),
            android_sdk: 35,
            tier_used: 1,
            app_version: "0.1.0".to_string(),
            passphrase: None,
        };
        let cancel = AtomicBool::new(false);
        let manifest = create_archive(&entries, &out.to_string_lossy(), &options, &cancel, |_| {})?;
        assert_eq!(manifest.entry_count, 2);
        assert!(manifest.dedup_saved_bytes >= payload.len() as u64);
        assert!(out.exists());

        let _ = fs::remove_dir_all(&dir);
        Ok(())
    }
}
