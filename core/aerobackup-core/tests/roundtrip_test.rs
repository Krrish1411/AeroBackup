use std::fs::{self, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::time::{SystemTime, UNIX_EPOCH};

use aerobackup_core::archive_reader::{
    extract_entries, inspect_archive, safe_join_dest, verify_archive,
};
use aerobackup_core::archive_writer::{create_archive, InputEntry, WriteOptions};
use aerobackup_core::error::AeroError;
use aerobackup_core::format::HEADER_LEN;
use aerobackup_core::scanner::{find_exact_duplicates, scan_storage};

fn temp_dir(label: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let dir = std::env::temp_dir().join(format!("aerobackup_it_{label}_{nanos}"));
    let _ = fs::create_dir_all(&dir);
    dir
}

fn default_opts() -> WriteOptions {
    WriteOptions {
        compression_level: 6,
        enable_lossless_jxl: false,
        device_model: "IntegrationTest".to_string(),
        android_sdk: 35,
        tier_used: 1,
        app_version: "0.1.0-test".to_string(),
        passphrase: None,
        base_archive_path: None,
        base_passphrase: None,
    }
}

fn pseudo_random_bytes(len: usize) -> Vec<u8> {
    let mut state: u64 = 0x9E37_79B9_7F4A_7C15;
    let mut out = Vec::with_capacity(len);
    for _ in 0..len {
        state ^= state << 13;
        state ^= state >> 7;
        state ^= state << 17;
        out.push((state & 0xFF) as u8);
    }
    out
}

#[test]
fn dedup_compression_and_single_file_restore() {
    let dir = temp_dir("dedup_restore");
    let compressible = b"AeroBackup-dedup-line-0123456789\n".repeat(10_000); // ~330 KB
    let random = pseudo_random_bytes(128 * 1024);

    let f1 = dir.join("a.txt");
    let f2 = dir.join("b.txt");
    let f3 = dir.join("c.txt");
    let fr = dir.join("rand.bin");
    fs::write(&f1, &compressible).ok();
    fs::write(&f2, &compressible).ok();
    fs::write(&f3, &compressible).ok();
    fs::write(&fr, &random).ok();

    let entries = vec![
        InputEntry {
            source_path: f1.to_string_lossy().to_string(),
            archive_path: "docs/a.txt".to_string(),
            category: "docs".to_string(),
        },
        InputEntry {
            source_path: f2.to_string_lossy().to_string(),
            archive_path: "docs/b.txt".to_string(),
            category: "docs".to_string(),
        },
        InputEntry {
            source_path: f3.to_string_lossy().to_string(),
            archive_path: "docs/c.txt".to_string(),
            category: "docs".to_string(),
        },
        InputEntry {
            source_path: fr.to_string_lossy().to_string(),
            archive_path: "other/rand.bin".to_string(),
            category: "other".to_string(),
        },
    ];

    let archive = dir.join("bundle.aerobackup");
    let archive_str = archive.to_string_lossy().to_string();
    let cancel = AtomicBool::new(false);
    let manifest = create_archive(&entries, &archive_str, &default_opts(), &cancel, |_| {})
        .expect("create_archive failed");
    assert_eq!(manifest.entry_count, 4);
    assert!(
        manifest.dedup_saved_bytes >= 600_000,
        "expected >= 600_000 dedup bytes, got {}",
        manifest.dedup_saved_bytes
    );

    let archive_file_len = fs::metadata(&archive).expect("metadata").len();
    let raw_total = (compressible.len() * 3 + random.len()) as u64;
    assert!(archive_file_len < raw_total / 2);

    let inspected = inspect_archive(&archive_str, None).expect("inspect");
    assert_eq!(inspected.entry_count, 4);

    let restore_dir = dir.join("restore");
    let count = extract_entries(
        &archive_str,
        &["docs/b.txt".to_string()],
        &restore_dir.to_string_lossy(),
        None,
        &cancel,
        |_| {},
    )
    .expect("extract single");
    assert_eq!(count, 1);

    let restored = fs::read(restore_dir.join("docs/b.txt")).expect("read restored");
    assert_eq!(blake3::hash(&restored), blake3::hash(&compressible));
    assert!(!restore_dir.join("docs/a.txt").exists());

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn tamper_detection_catches_one_byte_corruption() {
    let dir = temp_dir("tamper");
    // Incompressible payload is stored as RawPassthrough so a 1-byte flip always triggers BLAKE3 ChecksumMismatch.
    let payload = pseudo_random_bytes(8192);
    let src = dir.join("file.bin");
    fs::write(&src, &payload).expect("write src");

    let archive = dir.join("clean.aerobackup");
    let archive_str = archive.to_string_lossy().to_string();
    let cancel = AtomicBool::new(false);
    create_archive(
        &[InputEntry {
            source_path: src.to_string_lossy().to_string(),
            archive_path: "file.bin".to_string(),
            category: "other".to_string(),
        }],
        &archive_str,
        &default_opts(),
        &cancel,
        |_| {},
    )
    .expect("create");

    let report = verify_archive(&archive_str, None, &cancel, |_| {}).expect("clean verify");
    assert!(report.ok);

    // Flip 1 byte inside the first chunk frame payload (after 64B header + 9B frame prefix)
    let mut f = OpenOptions::new()
        .read(true)
        .write(true)
        .open(&archive)
        .expect("open archive");
    f.seek(SeekFrom::Start((HEADER_LEN + 10) as u64))
        .expect("seek");
    let mut byte = [0u8; 1];
    f.read_exact(&mut byte).expect("read byte");
    byte[0] ^= 0xFF;
    f.seek(SeekFrom::Start((HEADER_LEN + 10) as u64))
        .expect("seek back");
    f.write_all(&byte).expect("write byte");
    drop(f);

    let err = verify_archive(&archive_str, None, &cancel, |_| {});
    assert!(matches!(err, Err(AeroError::ChecksumMismatch { .. })));

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn path_traversal_is_strictly_rejected() {
    let root = Path::new("/tmp/aero_safe_root");
    assert!(safe_join_dest(root, "../evil.txt").is_err());
    assert!(safe_join_dest(root, "a/../../evil.txt").is_err());
    assert!(safe_join_dest(root, "/etc/passwd").is_err());
    assert!(safe_join_dest(root, "C:\\Windows\\system.ini").is_err());
    assert!(safe_join_dest(root, "DCIM/Camera/ok.jpg").is_ok());
}

#[test]
fn scanner_and_three_stage_duplicates_zero_false_positives() {
    let dir = temp_dir("scanner");
    let empty_dir = dir.join("empty_corpse");
    fs::create_dir_all(&empty_dir).expect("mkdir");

    let dup_bytes = b"ExactDuplicateBytes!".repeat(512); // 10 KB
    let diff_same_size = {
        let mut v = dup_bytes.clone();
        v[5000] = b'X';
        v
    };
    fs::write(dir.join("dup1.bin"), &dup_bytes).expect("dup1");
    fs::write(dir.join("dup2.bin"), &dup_bytes).expect("dup2");
    fs::write(dir.join("same_size_diff.bin"), &diff_same_size).expect("diff");
    fs::write(dir.join("old.apk"), vec![1u8; 8192]).expect("apk");

    let cancel = AtomicBool::new(false);
    let roots = vec![dir.to_string_lossy().to_string()];

    let scan = scan_storage(&roots, &cancel).expect("scan");
    assert_eq!(scan.total_file_count, 4);
    assert_eq!(scan.old_apks.len(), 1);
    assert_eq!(scan.empty_folders.len(), 1);

    let dups = find_exact_duplicates(&roots, 4096, &cancel).expect("dups");
    assert_eq!(dups.len(), 1);
    assert_eq!(dups[0].paths.len(), 2);
    assert_eq!(dups[0].reclaimable_bytes, dup_bytes.len() as u64);

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn zero_byte_file_roundtrip() {
    let dir = temp_dir("zero_byte");
    let empty = dir.join("empty.txt");
    fs::write(&empty, b"").expect("write empty");

    let archive = dir.join("empty.aerobackup");
    let archive_str = archive.to_string_lossy().to_string();
    let cancel = AtomicBool::new(false);
    let manifest = create_archive(
        &[InputEntry {
            source_path: empty.to_string_lossy().to_string(),
            archive_path: "empty.txt".to_string(),
            category: "docs".to_string(),
        }],
        &archive_str,
        &default_opts(),
        &cancel,
        |_| {},
    )
    .expect("create empty archive");
    assert_eq!(manifest.entry_count, 1);

    let report = verify_archive(&archive_str, None, &cancel, |_| {}).expect("verify empty archive");
    assert!(report.ok);

    let restore_dir = dir.join("restore");
    let count = extract_entries(
        &archive_str,
        &[],
        &restore_dir.to_string_lossy(),
        None,
        &cancel,
        |_| {},
    )
    .expect("extract empty");
    assert_eq!(count, 1);
    let restored_path = restore_dir.join("empty.txt");
    assert!(restored_path.exists());
    assert_eq!(fs::metadata(&restored_path).expect("meta").len(), 0);

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn cancel_cleans_up_tmp_file() {
    let dir = temp_dir("cancel_tmp");
    let src = dir.join("sample.bin");
    fs::write(&src, b"cancel-me").expect("write src");

    let archive = dir.join("cancelled.aerobackup");
    let tmp = PathBuf::from(format!("{}.tmp", archive.to_string_lossy()));
    let cancel = AtomicBool::new(true);

    let err = create_archive(
        &[InputEntry {
            source_path: src.to_string_lossy().to_string(),
            archive_path: "sample.bin".to_string(),
            category: "other".to_string(),
        }],
        &archive.to_string_lossy(),
        &default_opts(),
        &cancel,
        |_| {},
    );
    assert!(matches!(err, Err(AeroError::Cancelled)));
    assert!(!archive.exists());
    assert!(!tmp.exists());

    let _ = fs::remove_dir_all(&dir);
}
