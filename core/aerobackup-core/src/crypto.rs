use argon2::{Algorithm, Argon2, Params, Version};
use chacha20poly1305::aead::{Aead, KeyInit, Payload};
use chacha20poly1305::{Key, XChaCha20Poly1305, XNonce};
use rand_core::{OsRng, RngCore};

use crate::error::{AeroError, AeroResult};

pub const CRYPTO_HEADER_LEN: usize = 32;
pub const DOMAIN_CHUNK: u8 = 0x01;
pub const DOMAIN_MANIFEST: u8 = 0x02;
pub const DOMAIN_INDEX: u8 = 0x03;

const ARGON2_M_COST_KIB: u32 = 32 * 1024; // 32 MiB for budget Android RAM safety
const ARGON2_T_COST: u32 = 3;
const ARGON2_P_COST: u32 = 1;

/// 32-byte salt + nonce prefix stored immediately after the 64-byte ArchiveHeader.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CryptoHeader {
    pub salt: [u8; 16],
    pub nonce_prefix: [u8; 16],
}

impl CryptoHeader {
    pub fn generate() -> Self {
        let mut salt = [0u8; 16];
        let mut nonce_prefix = [0u8; 16];
        OsRng.fill_bytes(&mut salt);
        OsRng.fill_bytes(&mut nonce_prefix);
        Self { salt, nonce_prefix }
    }

    pub fn to_bytes(&self) -> [u8; CRYPTO_HEADER_LEN] {
        let mut out = [0u8; CRYPTO_HEADER_LEN];
        out[0..16].copy_from_slice(&self.salt);
        out[16..32].copy_from_slice(&self.nonce_prefix);
        out
    }

    pub fn from_bytes(buf: &[u8; CRYPTO_HEADER_LEN]) -> Self {
        let mut salt = [0u8; 16];
        let mut nonce_prefix = [0u8; 16];
        salt.copy_from_slice(&buf[0..16]);
        nonce_prefix.copy_from_slice(&buf[16..32]);
        Self { salt, nonce_prefix }
    }
}

/// Active encryption session holding the derived 256-bit key and header metadata.
#[derive(Debug, Clone)]
pub struct CryptoContext {
    pub header: CryptoHeader,
    pub key: [u8; 32],
}

impl CryptoContext {
    pub fn new(passphrase: &str) -> AeroResult<Self> {
        let header = CryptoHeader::generate();
        let key = derive_key(passphrase, &header.salt)?;
        Ok(Self { header, key })
    }

    pub fn from_header(passphrase: &str, header: CryptoHeader) -> AeroResult<Self> {
        let key = derive_key(passphrase, &header.salt)?;
        Ok(Self { header, key })
    }

    pub fn from_opt_passphrase(passphrase: Option<&str>) -> AeroResult<Option<Self>> {
        match passphrase.filter(|p| !p.is_empty()) {
            Some(pw) => Ok(Some(Self::new(pw)?)),
            None => Ok(None),
        }
    }
}

/// Derives a 32-byte key using Argon2id (32 MiB, 3 iterations, 1 lane).
pub fn derive_key(passphrase: &str, salt: &[u8; 16]) -> AeroResult<[u8; 32]> {
    if passphrase.is_empty() {
        return Err(AeroError::PassphraseRequired);
    }
    let params = Params::new(ARGON2_M_COST_KIB, ARGON2_T_COST, ARGON2_P_COST, Some(32))
        .map_err(|e| AeroError::CodecError(format!("argon2 params failed: {e}")))?;
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut key = [0u8; 32];
    argon2
        .hash_password_into(passphrase.as_bytes(), salt, &mut key)
        .map_err(|e| AeroError::CodecError(format!("argon2 key derivation failed: {e}")))?;
    Ok(key)
}

/// Constructs a unique 24-byte XChaCha20-Poly1305 nonce:
/// 16-byte prefix + 1-byte domain separator + 7-byte big-endian counter.
pub fn make_nonce(prefix: &[u8; 16], domain: u8, counter: u64) -> [u8; 24] {
    let mut nonce = [0u8; 24];
    nonce[0..16].copy_from_slice(prefix);
    nonce[16] = domain;
    let be = counter.to_be_bytes();
    nonce[17..24].copy_from_slice(&be[1..8]);
    nonce
}

/// Encrypts `plaintext` with XChaCha20-Poly1305 and associated data `aad`.
pub fn encrypt_block(
    key: &[u8; 32],
    nonce: &[u8; 24],
    aad: &[u8],
    plaintext: &[u8],
) -> AeroResult<Vec<u8>> {
    let cipher = XChaCha20Poly1305::new(Key::from_slice(key));
    cipher
        .encrypt(
            XNonce::from_slice(nonce),
            Payload {
                msg: plaintext,
                aad,
            },
        )
        .map_err(|e| AeroError::CodecError(format!("encryption failed: {e}")))
}

/// Decrypts `ciphertext` with XChaCha20-Poly1305 and verifies `aad` + Poly1305 tag.
pub fn decrypt_block(
    key: &[u8; 32],
    nonce: &[u8; 24],
    aad: &[u8],
    ciphertext: &[u8],
) -> AeroResult<Vec<u8>> {
    let cipher = XChaCha20Poly1305::new(Key::from_slice(key));
    cipher
        .decrypt(
            XNonce::from_slice(nonce),
            Payload {
                msg: ciphertext,
                aad,
            },
        )
        .map_err(|_| AeroError::InvalidPassphrase)
}
