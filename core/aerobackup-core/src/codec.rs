use std::io::Cursor;
use std::path::Path;

use crate::error::{AeroError, AeroResult};
use crate::format::CodecId;
use crate::jxl_codec;

const PASSTHROUGH_EXTS: &[&str] = &[
    "mp4", "mkv", "mov", "avi", "zip", "7z", "gz", "apk", "mp3", "aac", "ogg", "webp", "heic",
    "heif", "png", "jxl",
];

const METADATA_DICT_MAX_LEN: usize = 64 * 1024;
const DICT_TARGET_SIZE: usize = 8 * 1024;
const MIN_DICT_SAMPLES: usize = 5;

fn ext_lower(path: &str) -> String {
    Path::new(path)
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default()
}

fn is_jpeg_magic(head_bytes: &[u8]) -> bool {
    head_bytes.len() >= 3 && head_bytes[0] == 0xFF && head_bytes[1] == 0xD8 && head_bytes[2] == 0xFF
}

fn is_metadata_path(path: &str, ext: &str) -> bool {
    let lower = path.to_ascii_lowercase();
    ext == "json"
        || ext == "vcf"
        || lower.contains("sms")
        || lower.contains("call")
        || lower.contains("contact")
        || lower.contains("blueprint")
}

/// Chooses the optimal strictly lossless codec for a given file chunk.
pub fn detect_codec(
    path: &str,
    head_bytes: &[u8],
    raw_len: usize,
    has_dict: bool,
    enable_jxl: bool,
) -> CodecId {
    let ext = ext_lower(path);
    if PASSTHROUGH_EXTS.contains(&ext.as_str()) {
        return CodecId::RawPassthrough;
    }

    if (ext == "jpg" || ext == "jpeg") && is_jpeg_magic(head_bytes) {
        return if enable_jxl && cfg!(feature = "jxl-lossless") {
            CodecId::JxlLosslessJpeg
        } else {
            CodecId::RawPassthrough
        };
    }

    if has_dict && raw_len <= METADATA_DICT_MAX_LEN && is_metadata_path(path, &ext) {
        return CodecId::ZstdDict;
    }

    CodecId::ZstdStream
}

/// Trains a small Zstd dictionary from repetitive metadata samples when enough data exists.
pub fn train_metadata_dict(samples: &[&[u8]]) -> Option<Vec<u8>> {
    if samples.len() < MIN_DICT_SAMPLES {
        return None;
    }
    let total_bytes: usize = samples.iter().map(|s| s.len()).sum();
    if total_bytes < 512 {
        return None;
    }
    zstd::dict::from_samples(samples, DICT_TARGET_SIZE).ok()
}

/// Encodes a chunk using the selected codec, falling back to `RawPassthrough`
/// whenever compression would not strictly reduce size.
pub fn encode_chunk(
    codec: CodecId,
    raw: &[u8],
    level: i32,
    dict: Option<&[u8]>,
) -> AeroResult<(CodecId, Vec<u8>)> {
    let clamped_level = level.clamp(1, 22);
    match codec {
        CodecId::RawPassthrough => Ok((CodecId::RawPassthrough, raw.to_vec())),
        CodecId::JxlLosslessJpeg => match jxl_codec::encode_jpeg_lossless(raw)? {
            Some(jxl_bytes) => Ok((CodecId::JxlLosslessJpeg, jxl_bytes)),
            None => Ok((CodecId::RawPassthrough, raw.to_vec())),
        },
        CodecId::ZstdStream => {
            let compressed = zstd::bulk::compress(raw, clamped_level)
                .map_err(|e| AeroError::CodecError(format!("zstd compress failed: {e}")))?;
            if compressed.len() >= raw.len() {
                Ok((CodecId::RawPassthrough, raw.to_vec()))
            } else {
                Ok((CodecId::ZstdStream, compressed))
            }
        }
        CodecId::ZstdDict => {
            let Some(dict_bytes) = dict else {
                return encode_chunk(CodecId::ZstdStream, raw, clamped_level, None);
            };
            let mut compressor =
                zstd::stream::Encoder::with_dictionary(Vec::new(), clamped_level, dict_bytes)
                    .map_err(|e| AeroError::CodecError(format!("zstd dict init failed: {e}")))?;
            std::io::copy(&mut Cursor::new(raw), &mut compressor)
                .map_err(|e| AeroError::CodecError(format!("zstd dict write failed: {e}")))?;
            let compressed = compressor
                .finish()
                .map_err(|e| AeroError::CodecError(format!("zstd dict finish failed: {e}")))?;
            if compressed.len() >= raw.len() {
                Ok((CodecId::RawPassthrough, raw.to_vec()))
            } else {
                Ok((CodecId::ZstdDict, compressed))
            }
        }
    }
}

/// Decodes a chunk back to its exact uncompressed bytes and validates length.
pub fn decode_chunk(
    codec: CodecId,
    stored: &[u8],
    expected_raw_len: usize,
    dict: Option<&[u8]>,
) -> AeroResult<Vec<u8>> {
    let raw = match codec {
        CodecId::RawPassthrough => stored.to_vec(),
        CodecId::JxlLosslessJpeg => jxl_codec::decode_jxl_to_jpeg(stored)?,
        CodecId::ZstdStream => zstd::bulk::decompress(stored, expected_raw_len)
            .map_err(|e| AeroError::CodecError(format!("zstd decompress failed: {e}")))?,
        CodecId::ZstdDict => {
            let dict_bytes = dict.ok_or_else(|| {
                AeroError::CodecError("missing Zstd dictionary for ZstdDict chunk".to_string())
            })?;
            let mut decoder =
                zstd::stream::Decoder::with_dictionary(Cursor::new(stored), dict_bytes)
                    .map_err(|e| AeroError::CodecError(format!("zstd dict decode init: {e}")))?;
            let mut out = Vec::with_capacity(expected_raw_len);
            std::io::copy(&mut decoder, &mut out)
                .map_err(|e| AeroError::CodecError(format!("zstd dict decode failed: {e}")))?;
            out
        }
    };

    if raw.len() != expected_raw_len {
        return Err(AeroError::CodecError(format!(
            "decoded length mismatch: expected {expected_raw_len}, got {}",
            raw.len()
        )));
    }

    Ok(raw)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_passthrough_and_metadata_codecs() {
        assert_eq!(
            detect_codec("video.mp4", &[0; 8], 1024, true, true),
            CodecId::RawPassthrough
        );
        assert_eq!(
            detect_codec("app.apk", &[0; 8], 1024, true, true),
            CodecId::RawPassthrough
        );
        assert_eq!(
            detect_codec("meta/sms_threads.json", b"{}", 512, true, false),
            CodecId::ZstdDict
        );
        assert_eq!(
            detect_codec("notes/report.txt", b"hello", 512, true, false),
            CodecId::ZstdStream
        );
    }

    #[test]
    fn zstd_stream_round_trip_and_non_inflation_guard() -> AeroResult<()> {
        let compressible = b"AeroBackup lossless storage engine ".repeat(120);
        let (used, stored) = encode_chunk(CodecId::ZstdStream, &compressible, 6, None)?;
        assert_eq!(used, CodecId::ZstdStream);
        assert!(stored.len() < compressible.len());
        let decoded = decode_chunk(used, &stored, compressible.len(), None)?;
        assert_eq!(decoded, compressible);

        let tiny = b"abc";
        let (fallback_codec, fallback_bytes) = encode_chunk(CodecId::ZstdStream, tiny, 6, None)?;
        assert_eq!(fallback_codec, CodecId::RawPassthrough);
        assert_eq!(fallback_bytes, tiny);
        Ok(())
    }

    #[test]
    fn zstd_dict_round_trip_when_trained() -> AeroResult<()> {
        let samples_owned: Vec<Vec<u8>> = (0..12)
            .map(|i| {
                format!(
                    r#"{{"thread_id":{i},"address":"+91980000000{i}","body":"Backup verification message ok","date":176691840{i}}}"#
                )
                .into_bytes()
            })
            .collect();
        let sample_refs: Vec<&[u8]> = samples_owned.iter().map(|s| s.as_slice()).collect();
        let dict = train_metadata_dict(&sample_refs);
        if let Some(dict_bytes) = dict {
            let input = samples_owned[0].as_slice();
            let (used, stored) = encode_chunk(CodecId::ZstdDict, input, 6, Some(&dict_bytes))?;
            let decoded = decode_chunk(used, &stored, input.len(), Some(&dict_bytes))?;
            assert_eq!(decoded, input);
        }
        Ok(())
    }

    #[test]
    fn jpeg_falls_back_to_passthrough_when_jxl_disabled() -> AeroResult<()> {
        let jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0xFF, 0xD9];
        let detected = detect_codec("DCIM/photo.jpg", &jpeg, jpeg.len(), false, true);
        if !jxl_codec::is_jxl_enabled() {
            assert_eq!(detected, CodecId::RawPassthrough);
        }
        let (used, stored) = encode_chunk(CodecId::JxlLosslessJpeg, &jpeg, 6, None)?;
        if !jxl_codec::is_jxl_enabled() {
            assert_eq!(used, CodecId::RawPassthrough);
            assert_eq!(stored, jpeg);
        }
        Ok(())
    }
}
