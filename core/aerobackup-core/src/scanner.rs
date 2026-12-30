use std::cmp::{Ordering as CmpOrdering, Reverse};
use std::collections::{BinaryHeap, HashMap};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use walkdir::WalkDir;

use crate::error::{AeroError, AeroResult};

pub use crate::scanner_dups::find_exact_duplicates;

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
    #[serde(default)]
    pub telegram_bytes: u64,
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
    pub whatsapp_sent_files: Vec<FileItem>,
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
    if lower.contains("whatsapp") {
        return "WhatsApp";
    }
    if lower.contains("telegram") {
        return "Telegram";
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
        "zip" | "7z" | "rar" | "tar" | "gz" | "xz" | "aerobackup" => "Archives",
        _ => "Other",
    }
}

fn is_empty_dir(path: &Path) -> bool {
    std::fs::read_dir(path)
        .map(|mut entries| entries.next().is_none())
        .unwrap_or(false)
}

const TOP_LARGEST_CAP: usize = 50;

struct SizeOrderedFile(FileItem);

impl PartialEq for SizeOrderedFile {
    fn eq(&self, other: &Self) -> bool {
        self.0.size_bytes == other.0.size_bytes && self.0.path == other.0.path
    }
}
impl Eq for SizeOrderedFile {}
impl PartialOrd for SizeOrderedFile {
    fn partial_cmp(&self, other: &Self) -> Option<CmpOrdering> {
        Some(self.cmp(other))
    }
}
impl Ord for SizeOrderedFile {
    fn cmp(&self, other: &Self) -> CmpOrdering {
        self.0
            .size_bytes
            .cmp(&other.0.size_bytes)
            .then_with(|| self.0.path.cmp(&other.0.path))
    }
}

fn has_path_segment(path: &Path, seg: &str) -> bool {
    path.components()
        .any(|c| c.as_os_str().to_string_lossy().eq_ignore_ascii_case(seg))
}

/// Walks `root_paths` skipping symlinks and builds category, large-file, APK, and messaging summaries.
pub fn scan_storage(root_paths: &[String], cancel: &AtomicBool) -> AeroResult<StorageScanResult> {
    let mut total_used_bytes = 0u64;
    let mut total_file_count = 0u64;
    let mut cat_map: HashMap<&'static str, (u64, u64)> = HashMap::new();
    let mut largest_heap: BinaryHeap<Reverse<SizeOrderedFile>> =
        BinaryHeap::with_capacity(TOP_LARGEST_CAP + 1);
    let mut old_apks: Vec<FileItem> = Vec::new();
    let mut empty_folders: Vec<String> = Vec::new();
    let mut whatsapp_sent_files: Vec<FileItem> = Vec::new();
    let mut messaging = MessagingBuckets {
        received_bytes: 0,
        sent_bytes: 0,
        voice_docs_bytes: 0,
        cache_statuses_bytes: 0,
        telegram_bytes: 0,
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

            total_used_bytes = total_used_bytes.saturating_add(size);
            total_file_count = total_file_count.saturating_add(1);
            let slot = cat_map.entry(category).or_insert((0, 0));
            slot.0 = slot.0.saturating_add(size);
            slot.1 = slot.1.saturating_add(1);

            let item = FileItem {
                path: path.to_string_lossy().to_string(),
                name: entry.file_name().to_string_lossy().to_string(),
                size_bytes: size,
                mtime_ms,
                category: category.to_string(),
            };
            if category == "WhatsApp" {
                let is_wa_sent = has_path_segment(path, "sent");
                let is_wa_cache_or_status = has_path_segment(path, ".statuses")
                    || has_path_segment(path, "cache")
                    || has_path_segment(path, ".shared");
                let is_wa_voice_or_doc = has_path_segment(path, "whatsapp voice notes")
                    || has_path_segment(path, "whatsapp documents")
                    || has_path_segment(path, "whatsapp audio");
                if is_wa_sent {
                    messaging.sent_bytes = messaging.sent_bytes.saturating_add(size);
                    whatsapp_sent_files.push(item.clone());
                } else if is_wa_cache_or_status {
                    messaging.cache_statuses_bytes =
                        messaging.cache_statuses_bytes.saturating_add(size);
                    whatsapp_sent_files.push(item.clone());
                } else if is_wa_voice_or_doc {
                    messaging.voice_docs_bytes = messaging.voice_docs_bytes.saturating_add(size);
                } else {
                    messaging.received_bytes = messaging.received_bytes.saturating_add(size);
                }
            } else if category == "Telegram" {
                messaging.telegram_bytes = messaging.telegram_bytes.saturating_add(size);
            }

            if category == "APKs" {
                old_apks.push(item.clone());
            }
            largest_heap.push(Reverse(SizeOrderedFile(item)));
            if largest_heap.len() > TOP_LARGEST_CAP {
                largest_heap.pop();
            }
        }
    }

    let mut largest_files: Vec<FileItem> = largest_heap.into_iter().map(|r| r.0 .0).collect();
    largest_files.sort_by_key(|a| Reverse(a.size_bytes));
    old_apks.sort_by_key(|a| Reverse(a.size_bytes));
    whatsapp_sent_files.sort_by_key(|a| Reverse(a.size_bytes));
    whatsapp_sent_files.truncate(200);

    let mut categories: Vec<CategoryBreakdown> = cat_map
        .into_iter()
        .map(|(cat, (bytes, file_count))| CategoryBreakdown {
            category: cat.to_string(),
            bytes,
            file_count,
        })
        .collect();
    categories.sort_by_key(|a| Reverse(a.bytes));

    Ok(StorageScanResult {
        total_used_bytes,
        total_file_count,
        categories,
        largest_files,
        old_apks,
        empty_folders,
        whatsapp_sent_files,
        messaging,
        scanned_at_ms: now_ms(),
    })
}
