use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use blake3::Hasher;
use rayon::prelude::*;
use walkdir::WalkDir;

use crate::error::{AeroError, AeroResult};
use crate::scanner::DuplicateGroup;

const PARTIAL_HASH_LEN: usize = 4096;
const FULL_HASH_BUF: usize = 64 * 1024;
const DEFAULT_MIN_DUP_BYTES: u64 = 4096;

fn partial_blake3(path: &Path, size: u64) -> Option<[u8; 32]> {
    let mut file = File::open(path).ok()?;
    let mut hasher = Hasher::new();
    let mut buf = [0u8; PARTIAL_HASH_LEN];
    let n = file.read(&mut buf).ok()?;
    hasher.update(&buf[..n]);
    if size > PARTIAL_HASH_LEN as u64 {
        let seek_pos = size.saturating_sub(PARTIAL_HASH_LEN as u64);
        file.seek(SeekFrom::Start(seek_pos)).ok()?;
        let n_tail = file.read(&mut buf).ok()?;
        hasher.update(&buf[..n_tail]);
    }
    Some(hasher.finalize().into())
}

fn full_blake3(path: &Path) -> Option<[u8; 32]> {
    let mut file = File::open(path).ok()?;
    let mut hasher = Hasher::new();
    let mut buf = [0u8; FULL_HASH_BUF];
    loop {
        let n = file.read(&mut buf).ok()?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Some(hasher.finalize().into())
}

/// 3-stage exact duplicate hunter: size -> parallel 4KB head+tail hash -> parallel full BLAKE3.
pub fn find_exact_duplicates(
    root_paths: &[String],
    min_bytes: u64,
    cancel: &AtomicBool,
) -> AeroResult<Vec<DuplicateGroup>> {
    let threshold = if min_bytes == 0 {
        DEFAULT_MIN_DUP_BYTES
    } else {
        min_bytes
    };

    // Stage 1: Group by exact byte size
    let mut by_size: HashMap<u64, Vec<String>> = HashMap::new();
    for root in root_paths {
        for entry in WalkDir::new(root).follow_links(false).into_iter().flatten() {
            if cancel.load(Ordering::Relaxed) {
                return Err(AeroError::Cancelled);
            }
            if entry.file_type().is_symlink() || !entry.file_type().is_file() {
                continue;
            }
            let Ok(meta) = entry.metadata() else {
                continue;
            };
            if meta.len() >= threshold {
                by_size
                    .entry(meta.len())
                    .or_default()
                    .push(entry.path().to_string_lossy().to_string());
            }
        }
    }

    let size_candidates: Vec<(u64, String)> = by_size
        .into_iter()
        .filter(|(_, paths)| paths.len() > 1)
        .flat_map(|(sz, paths)| paths.into_iter().map(move |p| (sz, p)))
        .collect();

    // Stage 2: Parallel first 4KB + last 4KB BLAKE3
    let partial_results: Vec<((u64, [u8; 32]), String)> = size_candidates
        .par_iter()
        .filter_map(|(size, path)| {
            if cancel.load(Ordering::Relaxed) {
                return None;
            }
            let hash = partial_blake3(Path::new(path), *size)?;
            Some(((*size, hash), path.clone()))
        })
        .collect();
    if cancel.load(Ordering::Relaxed) {
        return Err(AeroError::Cancelled);
    }

    let mut by_partial: HashMap<(u64, [u8; 32]), Vec<String>> = HashMap::new();
    for (key, path) in partial_results {
        by_partial.entry(key).or_default().push(path);
    }

    let full_candidates: Vec<(u64, String)> = by_partial
        .into_iter()
        .filter(|(_, paths)| paths.len() > 1)
        .flat_map(|((sz, _), paths)| paths.into_iter().map(move |p| (sz, p)))
        .collect();

    // Stage 3: Parallel full streaming BLAKE3
    let full_results: Vec<((u64, [u8; 32]), String)> = full_candidates
        .par_iter()
        .filter_map(|(size, path)| {
            if cancel.load(Ordering::Relaxed) {
                return None;
            }
            let hash = full_blake3(Path::new(path))?;
            Some(((*size, hash), path.clone()))
        })
        .collect();
    if cancel.load(Ordering::Relaxed) {
        return Err(AeroError::Cancelled);
    }

    let mut by_full: HashMap<(u64, [u8; 32]), Vec<String>> = HashMap::new();
    for (key, path) in full_results {
        by_full.entry(key).or_default().push(path);
    }

    let mut groups: Vec<DuplicateGroup> = by_full
        .into_iter()
        .filter(|(_, paths)| paths.len() > 1)
        .map(|((size_bytes, hash), mut paths)| {
            paths.sort();
            let reclaimable_bytes = size_bytes.saturating_mul((paths.len() - 1) as u64);
            DuplicateGroup {
                hash_hex: blake3::Hash::from_bytes(hash).to_hex().to_string(),
                size_bytes,
                reclaimable_bytes,
                paths,
            }
        })
        .collect();

    groups.sort_by_key(|a| std::cmp::Reverse(a.reclaimable_bytes));
    Ok(groups)
}
