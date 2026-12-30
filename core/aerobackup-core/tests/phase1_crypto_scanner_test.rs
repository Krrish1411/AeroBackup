use std::fs::{self, File};
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use aerobackup_core::archive_reader::{extract_entries, inspect_archive, verify_archive};
use aerobackup_core::archive_writer::{create_archive, InputEntry, WriteOptions};
use aerobackup_core::error::AeroError;
use aerobackup_core::format::ChunkLocation;
use aerobackup_core::scanner::scan_storage;

fn temp_dir(label: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let dir = std::env::temp_dir().join(format!("aerobackup_p1_{label}_{nanos}"));
    let _ = fs::create_dir_all(&dir);
    dir
}

fn encrypted_opts(passphrase: Option<&str>) -> WriteOptions {
    WriteOptions {
        compression_level: 6,
        enable_lossless_jxl: false,
        device_model: "Phase1Test".to_string(),
        android_sdk: 35,
        tier_used: 1,
        app_version: "0.2.0-test".to_string(),
        passphrase: passphrase.map(str::to_string),
        base_archive_path: None,
        base_passphrase: None,
    }
}

#[test]
fn encrypted_roundtrip_restores_bytes_and_mtime() {
    let dir = temp_dir("enc_rt");
    let src = dir.join("secret.txt");
    let payload = b"Top-secret AeroBackup XChaCha20-Poly1305 payload!\n".repeat(1024);
    fs::write(&src, &payload).expect("write src");

    let expected_mtime_secs = 1_700_000_000u64;
    let target_mtime = UNIX_EPOCH + Duration::from_secs(expected_mtime_secs);
    File::options()
        .write(true)
        .open(&src)
        .expect("open src")
        .set_modified(target_mtime)
        .expect("set mtime");

    let archive = dir.join("enc.aerobackup");
    let archive_str = archive.to_string_lossy().to_string();
    let cancel = AtomicBool::new(false);
    let pw = "correct-horse-battery-staple";

    let manifest = create_archive(
        &[InputEntry {
            source_path: src.to_string_lossy().to_string(),
            archive_path: "docs/secret.txt".to_string(),
            category: "docs".to_string(),
        }],
        &archive_str,
        &encrypted_opts(Some(pw)),
        &cancel,
        |_| {},
    )
    .expect("create encrypted");
    assert_eq!(manifest.entry_count, 1);

    // Wrong or missing passphrase fails with exact error variants
    assert!(matches!(
        inspect_archive(&archive_str, None),
        Err(AeroError::PassphraseRequired)
    ));
    assert!(matches!(
        verify_archive(&archive_str, None, &cancel, |_| {}),
        Err(AeroError::PassphraseRequired)
    ));
    assert!(matches!(
        inspect_archive(&archive_str, Some("wrong-password")),
        Err(AeroError::InvalidPassphrase)
    ));
    assert!(matches!(
        verify_archive(&archive_str, Some("wrong-password"), &cancel, |_| {}),
        Err(AeroError::InvalidPassphrase)
    ));

    // Correct passphrase verifies & restores bytes + mtime
    let report = verify_archive(&archive_str, Some(pw), &cancel, |_| {}).expect("verify ok");
    assert!(report.ok);

    let restore_dir = dir.join("restore");
    let count = extract_entries(
        &archive_str,
        &[],
        &restore_dir.to_string_lossy(),
        Some(pw),
        &cancel,
        |_| {},
    )
    .expect("extract encrypted");
    assert_eq!(count, 1);

    let restored_path = restore_dir.join("docs/secret.txt");
    let restored = fs::read(&restored_path).expect("read restored");
    assert_eq!(restored, payload);

    let restored_secs = fs::metadata(&restored_path)
        .expect("meta")
        .modified()
        .expect("mtime")
        .duration_since(UNIX_EPOCH)
        .expect("duration")
        .as_secs();
    assert_eq!(restored_secs, expected_mtime_secs);

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn chunk_location_accepts_base64_and_legacy_integer_array() {
    let hash: [u8; 32] = *blake3::hash(b"compat-chunk").as_bytes();
    let loc = ChunkLocation {
        hash,
        offset: 128,
        stored_len: 512,
        raw_len: 1024,
        codec: 1,
        chunk_index: 3,
    };

    // New serialization uses a compact base64 string (not an array of 32 integers)
    let encoded = serde_json::to_value(&loc).expect("serialize");
    assert!(encoded["hash"].is_string());
    let decoded_b64: ChunkLocation = serde_json::from_value(encoded).expect("deserialize b64");
    assert_eq!(decoded_b64, loc);

    // Legacy integer-array JSON remains 100% readable
    let legacy = serde_json::json!({
        "hash": hash.to_vec(),
        "offset": 128,
        "stored_len": 512,
        "raw_len": 1024,
        "codec": 1
    });
    let decoded_legacy: ChunkLocation =
        serde_json::from_value(legacy).expect("deserialize legacy array");
    assert_eq!(decoded_legacy.hash, hash);
    assert_eq!(decoded_legacy.chunk_index, 0);
}

#[test]
fn whatsapp_segment_classifier_avoids_false_positives() {
    let dir = temp_dir("wa_filter");
    let wa_docs = dir.join("WhatsApp/Media/WhatsApp Documents");
    let wa_sent = dir.join("WhatsApp/Media/WhatsApp Images/Sent");
    fs::create_dir_all(&wa_docs).expect("mkdir docs");
    fs::create_dir_all(&wa_sent).expect("mkdir sent");

    let legit1 = wa_docs.join("presentation.pdf");
    let legit2 = wa_docs.join("order_status.pdf");
    let sent_img = wa_sent.join("IMG_01.jpg");
    fs::write(&legit1, vec![0xAA; 1024]).expect("write legit1");
    fs::write(&legit2, vec![0xBB; 1024]).expect("write legit2");
    fs::write(&sent_img, vec![0xCC; 2048]).expect("write sent");

    let cancel = AtomicBool::new(false);
    let scan = scan_storage(&[dir.to_string_lossy().to_string()], &cancel).expect("scan");

    assert_eq!(scan.messaging.sent_bytes, 2048);
    assert_eq!(scan.messaging.voice_docs_bytes, 2048);
    assert_eq!(scan.messaging.cache_statuses_bytes, 0);
    assert_eq!(scan.whatsapp_sent_files.len(), 1);
    assert!(scan.whatsapp_sent_files[0].name == "IMG_01.jpg");

    let _ = fs::remove_dir_all(&dir);
}
