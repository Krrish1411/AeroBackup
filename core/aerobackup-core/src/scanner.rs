use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use blake3::Hasher;
use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use walkdir::WalkDir;

use crate::error::{AeroError, AeroResult};

const PARTIAL_HASH_LEN: usize = 4096;
const FULL_HASH_BUF: usize = 64 * 1024;
const DEFAULT_MIN_DUP_BYTES: u64 = 4096;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CategoryBreakdown {
    pub category: String,
    pub bytes: u64,
    pub file_count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileItem {
    pub path: String,
    pub name: String,
    pub size_bytes: u64,
    pub mtime_ms: u64,
    pub category: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MessagingBuckets {
    pub received_bytes: u64,
    pub sent_bytes: u64,
    pub voice_docs_bytes: u64,
    pub cache_statuses_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DuplicateGroup {
    pub hash_hex: String,
    pub size_bytes: u64,
    pub reclaimable_bytes: u64,
    pub paths: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StorageScanResult {
    pub total_used_bytes: u64,
    pub total_file_count: u64,
    pub categories: Vec<CategoryBreakdown>,
    pub largest_files: Vec<FileItem>,
    pub old_apks: Vec<FileItem>,
    pub empty_folders: Vec<String>,
    pub messaging: MessagingBuckets,
    pub scanned_at_ms: u64,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn classify_path(path: &Path) -> &'static str {
    let lower = path.to_string_lossy().to_ascii_lowercase();
    if lower.contains("whatsapp") || lower.contains("telegram") {
        return "WhatsApp/Telegram";
    }
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "jpg" | "jpeg" | "png" | "webp" | "heic" | "heif" | "gif" => "Photos",
        "mp4" | "mkv" | "mov" | "avi" | "webm" => "Videos",
        "mp3" | "aac" | "ogg" | "flac" | "wav" | "m4a" => "Audio",
        "pdf" | "doc" | "docx" | "xls" | "xlsx" | "ppt" | "pptx" | "txt" | "md" => "Documents",
        "apk" | "apks" | "xapk" => "APKs",
        "zip" | "7z" | "rar" | "tar" | "gz" | "aerobackup" => "Archives",
        _ => "Other",
    }
}

fn is_empty_dir(path: &Path) -> bool {
    std::fs::read_dir(path)
        .map(|mut entries| entries.next().is_none())
        .unwrap_or(false)
}

/// Walks `root_paths` skipping symlinks and builds category, large-file, APK, and messaging summaries.
pub fn scan_storage(root_paths: &[String], cancel: &AtomicBool) -> AeroResult<StorageScanResult> {
    let mut total_used_bytes = 0u64;
    let mut total_file_count = 0u64;
    let mut cat_map: HashMap<&'static str, (u64, u64)> = HashMap::new();
    let mut all_files: Vec<FileItem> = Vec::new();
    let mut old_apks: Vec<FileItem> = Vec::new();
    let mut empty_folders: Vec<String> = Vec::new();
    let mut messaging = MessagingBuckets {
        received_bytes: 0,
        sent_bytes: 0,
        voice_docs_bytes: 0,
        cache_statuses_bytes: 0,
    };

    for root in root_paths {
        for entry in WalkDir::new(root).follow_links(false).into_iter().flatten() {
            if cancel.load(Ordering::Relaxed) {
                return Err(AeroError::Cancelled);
            }
            let path = entry.path();
            if entry.file_type().is_symlink() {
                continue;
            }
            if entry.file_type().is_dir() {
                if path != Path::new(root) && is_empty_dir(path) {
                    empty_folders.push(path.to_string_lossy().to_string());
                }
                continue;
            }
            if !entry.file_type().is_file() {
                continue;
            }
            let Ok(meta) = entry.metadata() else {
                continue;
            };
            let size = meta.len();
            let mtime_ms = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);
            let category = classify_path(path);
            let lower = path.to_string_lossy().to_ascii_lowercase();

            total_used_bytes = total_used_bytes.saturating_add(size);
            total_file_count = total_file_count.saturating_add(1);
            let slot = cat_map.entry(category).or_insert((0, 0));
            slot.0 = slot.0.saturating_add(size);
            slot.1 = slot.1.saturating_add(1);

            if category == "WhatsApp/Telegram" {
                if lower.contains("sent") {
                    messaging.sent_bytes = messaging.sent_bytes.saturating_add(size);
                } else if lower.contains("status") || lower.contains("cache") {
                    messaging.cache_statuses_bytes =
                        messaging.cache_statuses_bytes.saturating_add(size);
                } else if lower.contains("voice") || lower.contains("document") {
                    messaging.voice_docs_bytes = messaging.voice_docs_bytes.saturating_add(size);
                } else {
                    messaging.received_bytes = messaging.received_bytes.saturating_add(size);
                }
            }

            let item = FileItem {
                path: path.to_string_lossy().to_string(),
                name: entry.file_name().to_string_lossy().to_string(),
                size_bytes: size,
                mtime_ms,
                category: category.to_string(),
            };
            if category == "APKs" {
                old_apks.push(item.clone());
            }
            all_files.push(item);
        }
    }

    all_files.sort_by_key(|a| std::cmp::Reverse(a.size_bytes));
    all_files.truncate(50);
    old_apks.sort_by_key(|a| std::cmp::Reverse(a.size_bytes));

    let mut categories: Vec<CategoryBreakdown> = cat_map
        .into_iter()
        .map(|(cat, (bytes, file_count))| CategoryBreakdown {
            category: cat.to_string(),
            bytes,
            file_count,
        })
        .collect();
    categories.sort_by_key(|a| std::cmp::Reverse(a.bytes));

    Ok(StorageScanResult {
        total_used_bytes,
        total_file_count,
        categories,
        largest_files: all_files,
        old_apks,
        empty_folders,
        messaging,
        scanned_at_ms: now_ms(),
    })
}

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
