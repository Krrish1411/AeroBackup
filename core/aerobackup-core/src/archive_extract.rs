use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{BufWriter, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant, UNIX_EPOCH};

use blake3::Hasher;

use crate::archive_reader::{open_and_validate, read_and_decode_chunk, safe_join_dest};
use crate::archive_writer::ProgressUpdate;
use crate::error::{AeroError, AeroResult};

const PROGRESS_INTERVAL: Duration = Duration::from_millis(120);

/// Extracts all entries (when `selected_paths` is empty) or matching entries byte-exactly.
pub fn extract_entries(
    path: &str,
    selected_paths: &[String],
    dest_dir: &str,
    passphrase: Option<&str>,
    cancel: &AtomicBool,
    mut on_progress: impl FnMut(ProgressUpdate),
) -> AeroResult<u64> {
    let mut opened = open_and_validate(path, passphrase)?;
    let filter: Option<HashSet<&str>> = if selected_paths.is_empty() {
        None
    } else {
        Some(selected_paths.iter().map(String::as_str).collect())
    };

    let targets: Vec<_> = opened
        .manifest
        .entries
        .iter()
        .filter(|e| match &filter {
            None => true,
            Some(set) => set.contains(e.archive_path.as_str()),
        })
        .cloned()
        .collect();

    if filter.is_some() && targets.is_empty() {
        return Err(AeroError::EntryNotFound(
            "no matching entries found".to_string(),
        ));
    }

    let total_bytes: u64 = targets.iter().map(|e| e.original_size).sum();
    let mut processed = 0u64;
    let mut extracted = 0u64;
    let mut last_emit = Instant::now();
    let dest_root = Path::new(dest_dir);

    for entry in &targets {
        if cancel.load(Ordering::Relaxed) {
            return Err(AeroError::Cancelled);
        }
        let target_path = safe_join_dest(dest_root, &entry.archive_path)?;
        if let Some(parent) = target_path.parent() {
            fs::create_dir_all(parent)?;
        }

        let out_file = File::create(&target_path)?;
        let mut writer = BufWriter::with_capacity(64 * 1024, out_file);
        let mut hasher = Hasher::new();

        for hash_hex in &entry.chunk_hashes_hex {
            let loc = opened
                .chunk_map
                .get(hash_hex)
                .ok_or_else(|| AeroError::EntryNotFound(hash_hex.clone()))?
                .clone();
            let raw = read_and_decode_chunk(
                &mut opened.file,
                &loc,
                opened.dict.as_deref(),
                opened.crypto.as_ref(),
            )?;
            hasher.update(&raw);
            writer.write_all(&raw)?;
            processed = processed.saturating_add(raw.len() as u64);
        }
        writer.flush()?;
        let inner_file = writer
            .into_inner()
            .map_err(|e| AeroError::Io(e.into_error()))?;
        if entry.mtime_ms > 0 {
            let target_time = UNIX_EPOCH + Duration::from_millis(entry.mtime_ms);
            let _ = inner_file.set_modified(target_time);
        }
        drop(inner_file);

        if hasher.finalize().to_hex().as_str() != entry.file_blake3_hex {
            let _ = fs::remove_file(&target_path);
            return Err(AeroError::ChecksumMismatch {
                context: entry.archive_path.clone(),
            });
        }
        extracted = extracted.saturating_add(1);

        if last_emit.elapsed() >= PROGRESS_INTERVAL || extracted == targets.len() as u64 {
            last_emit = Instant::now();
            on_progress(ProgressUpdate {
                stage: "extracting".to_string(),
                current_item: entry.archive_path.clone(),
                processed_bytes: processed,
                total_bytes,
                stored_bytes: opened.manifest.total_stored_bytes,
            });
        }
    }

    Ok(extracted)
}
