use thiserror::Error;

/// Unified error type for all `aerobackup-core` archive, codec, and scanner operations.
#[derive(Debug, Error)]
pub enum AeroError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    #[error("JSON serialization error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("Invalid archive magic bytes")]
    InvalidMagic,

    #[error("Unsupported archive version: {major}.{minor}")]
    UnsupportedVersion { major: u16, minor: u16 },

    #[error("Corrupt or truncated archive footer")]
    CorruptFooter,

    #[error("Checksum mismatch in {context}")]
    ChecksumMismatch { context: String },

    #[error("Codec error: {0}")]
    CodecError(String),

    #[error("Entry not found: {0}")]
    EntryNotFound(String),

    #[error("Operation cancelled")]
    Cancelled,

    #[error("Invalid argument: {0}")]
    InvalidArgument(String),

    #[error("Passphrase required to open encrypted archive")]
    PassphraseRequired,

    #[error("Invalid passphrase or corrupted encrypted block")]
    InvalidPassphrase,
}

impl AeroError {
    /// Stable negative integer code for JNI / Kotlin bridge consumption.
    pub fn code(&self) -> i32 {
        match self {
            Self::Io(_) => -1,
            Self::Json(_) => -2,
            Self::InvalidMagic => -3,
            Self::UnsupportedVersion { .. } => -4,
            Self::CorruptFooter => -5,
            Self::ChecksumMismatch { .. } => -6,
            Self::CodecError(_) => -7,
            Self::EntryNotFound(_) => -8,
            Self::Cancelled => -9,
            Self::InvalidArgument(_) => -10,
            Self::PassphraseRequired => -11,
            Self::InvalidPassphrase => -12,
        }
    }
}

pub type AeroResult<T> = Result<T, AeroError>;
