mod archive_extract;
pub mod archive_reader;
pub mod archive_writer;
pub mod codec;
pub mod crypto;
pub mod error;
pub mod format;
pub mod incremental;
#[cfg(feature = "android-jni")]
pub mod jni_bridge;
#[cfg(feature = "android-jni")]
mod jni_progress;
pub mod jxl_codec;
pub mod scanner;
mod scanner_dups;
mod writer_chunks;

pub const ENGINE_VERSION: &str = env!("CARGO_PKG_VERSION");

#[cfg(test)]
mod tests {
    use super::error::AeroError;
    use super::ENGINE_VERSION;
    use std::collections::HashSet;

    #[test]
    fn engine_version_is_non_empty() {
        assert!(!ENGINE_VERSION.is_empty());
    }

    #[test]
    fn error_codes_are_unique_negative_values() {
        let samples = vec![
            AeroError::Io(std::io::Error::other("io")),
            AeroError::Json(serde_json::from_str::<serde_json::Value>("{").unwrap_err()),
            AeroError::InvalidMagic,
            AeroError::UnsupportedVersion { major: 9, minor: 0 },
            AeroError::CorruptFooter,
            AeroError::ChecksumMismatch {
                context: "chunk".to_string(),
            },
            AeroError::CodecError("codec".to_string()),
            AeroError::EntryNotFound("missing.txt".to_string()),
            AeroError::Cancelled,
            AeroError::InvalidArgument("bad".to_string()),
            AeroError::PassphraseRequired,
            AeroError::InvalidPassphrase,
        ];

        let mut seen = HashSet::new();
        for err in samples {
            let code = err.code();
            assert!(code < 0, "expected negative code, got {code}");
            assert!(seen.insert(code), "duplicate error code {code}");
        }
        assert_eq!(seen.len(), 12);
    }
}
