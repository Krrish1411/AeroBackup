use crate::error::AeroResult;

#[cfg(not(feature = "jxl-lossless"))]
use crate::error::AeroError;

/// Returns `true` when this build was compiled with the `jxl-lossless` Cargo feature.
pub fn is_jxl_enabled() -> bool {
    cfg!(feature = "jxl-lossless")
}

/// Validates JPEG SOI (`FF D8 FF`) and EOI (`FF D9`) markers.
pub fn is_valid_jpeg_frame(bytes: &[u8]) -> bool {
    bytes.len() >= 5
        && bytes[0] == 0xFF
        && bytes[1] == 0xD8
        && bytes[2] == 0xFF
        && bytes[bytes.len() - 2] == 0xFF
        && bytes[bytes.len() - 1] == 0xD9
}

#[cfg(feature = "jxl-lossless")]
pub fn encode_jpeg_lossless(jpeg_bytes: &[u8]) -> AeroResult<Option<Vec<u8>>> {
    use crate::error::AeroError;
    use jpegxl_rs::encode::EncoderSpeed;
    use jpegxl_rs::encoder_builder;

    if !is_valid_jpeg_frame(jpeg_bytes) {
        return Ok(None);
    }

    let orig_hash = blake3::hash(jpeg_bytes);

    let mut encoder = encoder_builder()
        .lossless(true)
        .speed(EncoderSpeed::Squirrel)
        .build()
        .map_err(|e| AeroError::CodecError(format!("jxl encoder init failed: {e}")))?;

    let encoded = match encoder.encode_jpeg(jpeg_bytes) {
        Ok(res) => res.data,
        Err(_) => return Ok(None),
    };

    if encoded.len() >= jpeg_bytes.len() {
        return Ok(None);
    }

    // Mandatory round-trip safety guard: byte-exact BLAKE3 parity or raw fallback.
    let reconstructed = match decode_jxl_to_jpeg(&encoded) {
        Ok(bytes) => bytes,
        Err(_) => return Ok(None),
    };

    if blake3::hash(&reconstructed) == orig_hash {
        Ok(Some(encoded))
    } else {
        Ok(None)
    }
}

#[cfg(feature = "jxl-lossless")]
pub fn decode_jxl_to_jpeg(jxl_bytes: &[u8]) -> AeroResult<Vec<u8>> {
    use crate::error::AeroError;
    use jpegxl_rs::decode::Data;
    use jpegxl_rs::decoder_builder;

    let decoder = decoder_builder()
        .build()
        .map_err(|e| AeroError::CodecError(format!("jxl decoder init failed: {e}")))?;

    let (_meta, data) = decoder
        .reconstruct(jxl_bytes)
        .map_err(|e| AeroError::CodecError(format!("jxl reconstruct failed: {e}")))?;

    match data {
        Data::Jpeg(jpeg) => Ok(jpeg),
        _ => Err(AeroError::CodecError(
            "jxl stream did not contain reconstructible JPEG data".to_string(),
        )),
    }
}

#[cfg(not(feature = "jxl-lossless"))]
pub fn encode_jpeg_lossless(_jpeg_bytes: &[u8]) -> AeroResult<Option<Vec<u8>>> {
    Ok(None)
}

#[cfg(not(feature = "jxl-lossless"))]
pub fn decode_jxl_to_jpeg(_jxl_bytes: &[u8]) -> AeroResult<Vec<u8>> {
    Err(AeroError::CodecError(
        "jxl-lossless feature not enabled in this build".to_string(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_invalid_or_truncated_jpeg_bytes() -> AeroResult<()> {
        assert!(!is_valid_jpeg_frame(b""));
        assert!(!is_valid_jpeg_frame(b"not a jpeg"));
        assert!(!is_valid_jpeg_frame(&[0xFF, 0xD8, 0xFF, 0x00]));
        assert_eq!(encode_jpeg_lossless(b"not a jpeg")?, None);
        assert_eq!(encode_jpeg_lossless(&[0xFF, 0xD8, 0xFF, 0x00])?, None);
        Ok(())
    }

    #[cfg(not(feature = "jxl-lossless"))]
    #[test]
    fn disabled_feature_falls_back_gracefully() -> AeroResult<()> {
        assert!(!is_jxl_enabled());
        let fake_jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0xFF, 0xD9];
        assert_eq!(encode_jpeg_lossless(&fake_jpeg)?, None);
        assert!(decode_jxl_to_jpeg(b"fake").is_err());
        Ok(())
    }
}
