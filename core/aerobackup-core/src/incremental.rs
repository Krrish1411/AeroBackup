use std::collections::HashMap;
use std::fs;
use std::path::Path;

use crate::archive_reader::inspect_archive;
use crate::archive_writer::InputEntry;
use crate::error::AeroResult;
use crate::writer_chunks::file_mtime_ms;

/// Output of comparing candidate backup entries against a previous base archive.
#[derive(Debug, Clone)]
pub struct IncrementalPlan {
    pub base_archive_id: String,
    pub entries_to_pack: Vec<InputEntry>,
    pub skipped_unchanged_count: u64,
    pub skipped_unchanged_bytes: u64,
}

/// Builds an incremental packing plan by matching `(archive_path, size, mtime_ms)`
/// against the manifest of `base_archive_path`.
pub fn build_incremental_plan(
    base_archive_path: &Path,
    base_passphrase: Option<&str>,
    entries: &[InputEntry],
) -> AeroResult<IncrementalPlan> {
    let base_manifest = inspect_archive(&base_archive_path.to_string_lossy(), base_passphrase)?;
    let mut base_index: HashMap<String, (u64, u64)> =
        HashMap::with_capacity(base_manifest.entries.len());
    for entry in &base_manifest.entries {
        base_index.insert(
            entry.archive_path.clone(),
            (entry.original_size, entry.mtime_ms),
        );
    }

    let mut entries_to_pack = Vec::new();
    let mut skipped_unchanged_count = 0u64;
    let mut skipped_unchanged_bytes = 0u64;

    for entry in entries {
        let src_path = Path::new(&entry.source_path);
        let size = fs::metadata(src_path).map(|m| m.len()).unwrap_or(0);
        let mtime = file_mtime_ms(src_path);

        if let Some(&(base_size, base_mtime)) = base_index.get(&entry.archive_path) {
            if base_size == size && base_mtime == mtime {
                skipped_unchanged_count = skipped_unchanged_count.saturating_add(1);
                skipped_unchanged_bytes = skipped_unchanged_bytes.saturating_add(size);
                continue;
            }
        }
        entries_to_pack.push(entry.clone());
    }

    Ok(IncrementalPlan {
        base_archive_id: base_manifest.archive_id,
        entries_to_pack,
        skipped_unchanged_count,
        skipped_unchanged_bytes,
    })
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::AtomicBool;

    use super::*;
    use crate::archive_reader::open_and_validate;
    use crate::archive_writer::{create_archive, WriteOptions};
    use crate::format::{ArchiveHeader, FLAG_INCREMENTAL_LINK, HEADER_LEN};
    use std::io::Read;

    fn read_flags(path: &Path) -> AeroResult<u32> {
        let mut f = fs::File::open(path)?;
        let mut buf = [0u8; HEADER_LEN];
        f.read_exact(&mut buf)?;
        Ok(ArchiveHeader::from_bytes(&buf)?.flags)
    }

    fn base_opts() -> WriteOptions {
        WriteOptions {
            compression_level: 3,
            enable_lossless_jxl: false,
            device_model: "Test".to_string(),
            android_sdk: 35,
            tier_used: 1,
            app_version: "0.1.0-beta.1".to_string(),
            passphrase: None,
            base_archive_path: None,
            base_passphrase: None,
        }
    }

    #[test]
    fn incremental_skips_unchanged_and_sets_flag() -> AeroResult<()> {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!("aerobackup_inc_{stamp}"));
        fs::create_dir_all(&dir)?;

        let photo1 = dir.join("photo1.jpg");
        let doc1 = dir.join("doc1.txt");
        fs::write(&photo1, b"unchanged jpeg bytes".repeat(64))?;
        fs::write(&doc1, b"hello version 1")?;

        let base_path = dir.join("base.aerobackup");
        let base_entries = vec![
            InputEntry {
                source_path: photo1.to_string_lossy().to_string(),
                archive_path: "photos/photo1.jpg".to_string(),
                category: "photos".to_string(),
            },
            InputEntry {
                source_path: doc1.to_string_lossy().to_string(),
                archive_path: "docs/doc1.txt".to_string(),
                category: "docs".to_string(),
            },
        ];
        let cancel = AtomicBool::new(false);
        let base_manifest = create_archive(
            &base_entries,
            &base_path.to_string_lossy(),
            &base_opts(),
            &cancel,
            |_| {},
        )?;

        // Add photo2.jpg and modify doc1.txt; keep photo1.jpg untouched.
        let photo2 = dir.join("photo2.jpg");
        fs::write(&photo2, b"brand new jpeg bytes".repeat(32))?;
        fs::write(&doc1, b"hello version 2 - modified content!")?;

        let mut inc_entries = base_entries;
        inc_entries.push(InputEntry {
            source_path: photo2.to_string_lossy().to_string(),
            archive_path: "photos/photo2.jpg".to_string(),
            category: "photos".to_string(),
        });

        let inc_path = dir.join("inc.aerobackup");
        let mut inc_opts = base_opts();
        inc_opts.base_archive_path = Some(base_path.to_string_lossy().to_string());
        let inc_manifest = create_archive(
            &inc_entries,
            &inc_path.to_string_lossy(),
            &inc_opts,
            &cancel,
            |_| {},
        )?;

        assert_ne!(read_flags(&inc_path)? & FLAG_INCREMENTAL_LINK, 0);
        let inspected = inspect_archive(&inc_path.to_string_lossy(), None)?;
        assert_eq!(inspected.base_archive_id, Some(base_manifest.archive_id));
        assert_eq!(inspected.skipped_unchanged_count, 1);
        assert_eq!(inc_manifest.entry_count, 2);

        let names: Vec<&str> = inspected
            .entries
            .iter()
            .map(|e| e.archive_path.as_str())
            .collect();
        assert!(names.contains(&"photos/photo2.jpg"));
        assert!(names.contains(&"docs/doc1.txt"));
        assert!(!names.contains(&"photos/photo1.jpg"));

        // Verify empty-delta incremental archive (0 changed files) succeeds cleanly.
        let empty_path = dir.join("empty_inc.aerobackup");
        let mut empty_opts = base_opts();
        empty_opts.base_archive_path = Some(inc_path.to_string_lossy().to_string());
        let _ = open_and_validate(&inc_path.to_string_lossy(), None)?;
        let empty_manifest = create_archive(
            &inc_entries[1..], // doc1.txt & photo2.jpg both unchanged vs inc_manifest
            &empty_path.to_string_lossy(),
            &empty_opts,
            &cancel,
            |_| {},
        )?;
        assert_eq!(empty_manifest.entry_count, 0);
        assert_eq!(empty_manifest.skipped_unchanged_count, 2);
        assert_ne!(read_flags(&empty_path)? & FLAG_INCREMENTAL_LINK, 0);

        let _ = fs::remove_dir_all(&dir);
        Ok(())
    }

    #[test]
    fn dedup_writer_skips_duplicate_payloads_and_writes_footer() -> AeroResult<()> {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let dir = std::env::temp_dir().join(format!("aerobackup_w_test_{stamp}"));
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
        let mut options = base_opts();
        options.compression_level = 6;
        options.app_version = "0.1.0".to_string();
        let cancel = AtomicBool::new(false);
        let manifest = create_archive(&entries, &out.to_string_lossy(), &options, &cancel, |_| {})?;
        assert_eq!(manifest.entry_count, 2);
        assert!(manifest.dedup_saved_bytes >= payload.len() as u64);
        assert!(out.exists());

        let _ = fs::remove_dir_all(&dir);
        Ok(())
    }
}
