use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde::{Deserialize, Deserializer, Serialize, Serializer};

use crate::error::{AeroError, AeroResult};

pub const MAGIC_HEADER: [u8; 4] = *b"ABK1";
pub const MAGIC_FOOTER: [u8; 4] = *b"1KBA";
pub const FORMAT_VERSION_MAJOR: u16 = 1;
pub const FORMAT_VERSION_MINOR: u16 = 0;
pub const HEADER_LEN: usize = 64;
pub const FOOTER_LEN: usize = 48;

pub const FLAG_HAS_JXL: u32 = 1 << 0;
pub const FLAG_HAS_ZSTD_DICT: u32 = 1 << 1;
pub const FLAG_ENCRYPTED_CHACHA20: u32 = 1 << 2;
pub const FLAG_INCREMENTAL_LINK: u32 = 1 << 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[repr(u8)]
pub enum CodecId {
    RawPassthrough = 0x00,
    ZstdStream = 0x01,
    ZstdDict = 0x02,
    JxlLosslessJpeg = 0x03,
}

impl TryFrom<u8> for CodecId {
    type Error = AeroError;

    fn try_from(value: u8) -> Result<Self, Self::Error> {
        match value {
            0x00 => Ok(Self::RawPassthrough),
            0x01 => Ok(Self::ZstdStream),
            0x02 => Ok(Self::ZstdDict),
            0x03 => Ok(Self::JxlLosslessJpeg),
            other => Err(AeroError::CodecError(format!(
                "unknown codec id: {other:#x}"
            ))),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ArchiveHeader {
    pub version_major: u16,
    pub version_minor: u16,
    pub flags: u32,
    pub created_unix_ms: u64,
    pub dict_offset: u64,
    pub dict_len: u32,
    pub chunk_index_offset: u64,
    pub manifest_offset: u64,
    pub reserved: [u8; 16],
}

impl ArchiveHeader {
    pub fn new(flags: u32, created_unix_ms: u64) -> Self {
        Self {
            version_major: FORMAT_VERSION_MAJOR,
            version_minor: FORMAT_VERSION_MINOR,
            flags,
            created_unix_ms,
            dict_offset: 0,
            dict_len: 0,
            chunk_index_offset: 0,
            manifest_offset: 0,
            reserved: [0u8; 16],
        }
    }

    pub fn to_bytes(&self) -> [u8; HEADER_LEN] {
        let mut buf = [0u8; HEADER_LEN];
        buf[0..4].copy_from_slice(&MAGIC_HEADER);
        buf[4..6].copy_from_slice(&self.version_major.to_le_bytes());
        buf[6..8].copy_from_slice(&self.version_minor.to_le_bytes());
        buf[8..12].copy_from_slice(&self.flags.to_le_bytes());
        buf[12..20].copy_from_slice(&self.created_unix_ms.to_le_bytes());
        buf[20..28].copy_from_slice(&self.dict_offset.to_le_bytes());
        buf[28..32].copy_from_slice(&self.dict_len.to_le_bytes());
        buf[32..40].copy_from_slice(&self.chunk_index_offset.to_le_bytes());
        buf[40..48].copy_from_slice(&self.manifest_offset.to_le_bytes());
        buf[48..64].copy_from_slice(&self.reserved);
        buf
    }

    pub fn from_bytes(buf: &[u8; HEADER_LEN]) -> AeroResult<Self> {
        if buf[0..4] != MAGIC_HEADER {
            return Err(AeroError::InvalidMagic);
        }
        let version_major = u16::from_le_bytes([buf[4], buf[5]]);
        let version_minor = u16::from_le_bytes([buf[6], buf[7]]);
        if version_major != FORMAT_VERSION_MAJOR {
            return Err(AeroError::UnsupportedVersion {
                major: version_major,
                minor: version_minor,
            });
        }
        let flags = u32::from_le_bytes([buf[8], buf[9], buf[10], buf[11]]);
        let created_unix_ms = u64::from_le_bytes([
            buf[12], buf[13], buf[14], buf[15], buf[16], buf[17], buf[18], buf[19],
        ]);
        let dict_offset = u64::from_le_bytes([
            buf[20], buf[21], buf[22], buf[23], buf[24], buf[25], buf[26], buf[27],
        ]);
        let dict_len = u32::from_le_bytes([buf[28], buf[29], buf[30], buf[31]]);
        let chunk_index_offset = u64::from_le_bytes([
            buf[32], buf[33], buf[34], buf[35], buf[36], buf[37], buf[38], buf[39],
        ]);
        let manifest_offset = u64::from_le_bytes([
            buf[40], buf[41], buf[42], buf[43], buf[44], buf[45], buf[46], buf[47],
        ]);
        let mut reserved = [0u8; 16];
        reserved.copy_from_slice(&buf[48..64]);
        Ok(Self {
            version_major,
            version_minor,
            flags,
            created_unix_ms,
            dict_offset,
            dict_len,
            chunk_index_offset,
            manifest_offset,
            reserved,
        })
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ArchiveFooter {
    pub chunk_index_offset: u64,
    pub manifest_offset: u64,
    pub manifest_stored_len: u32,
    pub footer_blake3: [u8; 24],
}

impl ArchiveFooter {
    pub fn to_bytes(&self) -> [u8; FOOTER_LEN] {
        let mut buf = [0u8; FOOTER_LEN];
        buf[0..8].copy_from_slice(&self.chunk_index_offset.to_le_bytes());
        buf[8..16].copy_from_slice(&self.manifest_offset.to_le_bytes());
        buf[16..20].copy_from_slice(&self.manifest_stored_len.to_le_bytes());
        buf[20..44].copy_from_slice(&self.footer_blake3);
        buf[44..48].copy_from_slice(&MAGIC_FOOTER);
        buf
    }

    pub fn from_bytes(buf: &[u8; FOOTER_LEN]) -> AeroResult<Self> {
        if buf[44..48] != MAGIC_FOOTER {
            return Err(AeroError::CorruptFooter);
        }
        let chunk_index_offset = u64::from_le_bytes([
            buf[0], buf[1], buf[2], buf[3], buf[4], buf[5], buf[6], buf[7],
        ]);
        let manifest_offset = u64::from_le_bytes([
            buf[8], buf[9], buf[10], buf[11], buf[12], buf[13], buf[14], buf[15],
        ]);
        let manifest_stored_len = u32::from_le_bytes([buf[16], buf[17], buf[18], buf[19]]);
        let mut footer_blake3 = [0u8; 24];
        footer_blake3.copy_from_slice(&buf[20..44]);
        Ok(Self {
            chunk_index_offset,
            manifest_offset,
            manifest_stored_len,
            footer_blake3,
        })
    }
}

/// Serializes `[u8; 32]` as 43-char URL-safe unpadded base64 (~65% smaller than JSON array).
/// Deserializes either base64 string OR legacy 32-element integer array for backward compatibility.
mod hash_b64 {
    use super::*;

    #[derive(Deserialize)]
    #[serde(untagged)]
    enum HashRepr {
        B64(String),
        Bytes(Vec<u8>),
    }

    pub fn serialize<S: Serializer>(hash: &[u8; 32], ser: S) -> Result<S::Ok, S::Error> {
        ser.serialize_str(&URL_SAFE_NO_PAD.encode(hash))
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(de: D) -> Result<[u8; 32], D::Error> {
        let bytes = match HashRepr::deserialize(de)? {
            HashRepr::B64(s) => URL_SAFE_NO_PAD
                .decode(s)
                .map_err(serde::de::Error::custom)?,
            HashRepr::Bytes(v) => v,
        };
        bytes
            .try_into()
            .map_err(|_| serde::de::Error::custom("chunk hash must be 32 bytes"))
    }
}

fn is_zero_u64(v: &u64) -> bool {
    *v == 0
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ChunkLocation {
    #[serde(with = "hash_b64")]
    pub hash: [u8; 32],
    pub offset: u64,
    pub stored_len: u32,
    pub raw_len: u32,
    pub codec: u8,
    #[serde(default, skip_serializing_if = "is_zero_u64")]
    pub chunk_index: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ManifestEntry {
    pub archive_path: String,
    pub category: String,
    pub original_size: u64,
    pub mtime_ms: u64,
    pub file_blake3_hex: String,
    pub chunk_hashes_hex: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ArchiveManifest {
    pub archive_id: String,
    pub created_unix_ms: u64,
    pub app_version: String,
    pub device_model: String,
    pub android_sdk: u32,
    pub tier_used: u8,
    pub total_original_bytes: u64,
    pub total_stored_bytes: u64,
    pub dedup_saved_bytes: u64,
    pub jxl_saved_bytes: u64,
    pub entry_count: u64,
    #[serde(default)]
    pub base_archive_id: Option<String>,
    #[serde(default)]
    pub skipped_unchanged_count: u64,
    pub entries: Vec<ManifestEntry>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn header_round_trip_exact_64_bytes() -> AeroResult<()> {
        let mut header = ArchiveHeader::new(FLAG_HAS_ZSTD_DICT, 1_766_918_400_000);
        header.dict_offset = 64;
        header.dict_len = 4096;
        header.chunk_index_offset = 10_000;
        header.manifest_offset = 12_345;
        let bytes = header.to_bytes();
        assert_eq!(bytes.len(), HEADER_LEN);
        assert_eq!(&bytes[0..4], &MAGIC_HEADER);
        let decoded = ArchiveHeader::from_bytes(&bytes)?;
        assert_eq!(decoded, header);
        Ok(())
    }

    #[test]
    fn footer_round_trip_exact_48_bytes() -> AeroResult<()> {
        let footer = ArchiveFooter {
            chunk_index_offset: 1024,
            manifest_offset: 2048,
            manifest_stored_len: 512,
            footer_blake3: [0xAB; 24],
        };
        let bytes = footer.to_bytes();
        assert_eq!(bytes.len(), FOOTER_LEN);
        assert_eq!(&bytes[44..48], &MAGIC_FOOTER);
        let decoded = ArchiveFooter::from_bytes(&bytes)?;
        assert_eq!(decoded, footer);
        Ok(())
    }

    #[test]
    fn rejects_bad_magic_and_allows_encryption_flag() {
        let mut bad = ArchiveHeader::new(0, 1).to_bytes();
        bad[0] = b'X';
        assert!(matches!(
            ArchiveHeader::from_bytes(&bad),
            Err(AeroError::InvalidMagic)
        ));

        let encrypted = ArchiveHeader::new(FLAG_ENCRYPTED_CHACHA20, 1).to_bytes();
        let parsed = ArchiveHeader::from_bytes(&encrypted).expect("encryption flag allowed");
        assert_eq!(
            parsed.flags & FLAG_ENCRYPTED_CHACHA20,
            FLAG_ENCRYPTED_CHACHA20
        );

        let mut bad_footer = [0u8; FOOTER_LEN];
        bad_footer[44..48].copy_from_slice(b"NOPE");
        assert!(matches!(
            ArchiveFooter::from_bytes(&bad_footer),
            Err(AeroError::CorruptFooter)
        ));
    }

    #[test]
    fn codec_id_try_from_validates_known_values() -> AeroResult<()> {
        assert_eq!(CodecId::try_from(0x00)?, CodecId::RawPassthrough);
        assert_eq!(CodecId::try_from(0x01)?, CodecId::ZstdStream);
        assert_eq!(CodecId::try_from(0x02)?, CodecId::ZstdDict);
        assert_eq!(CodecId::try_from(0x03)?, CodecId::JxlLosslessJpeg);
        assert!(matches!(
            CodecId::try_from(0xFF),
            Err(AeroError::CodecError(_))
        ));
        Ok(())
    }
}
