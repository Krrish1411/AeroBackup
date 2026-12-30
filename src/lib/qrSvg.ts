/**
 * Pure-TypeScript QR Code Byte-mode encoder (EC Level L, Versions 1–4, max 78 bytes).
 * Zero external dependencies — built for local LAN URLs like `http://192.168.1.42:47821/`.
 */

interface VersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecCodewords: number;
  alignCenter: number | null;
}

const VERSIONS: VersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecCodewords: 7, alignCenter: null },
  { version: 2, size: 25, dataCodewords: 34, ecCodewords: 10, alignCenter: 18 },
  { version: 3, size: 29, dataCodewords: 55, ecCodewords: 15, alignCenter: 22 },
  { version: 4, size: 33, dataCodewords: 80, ecCodewords: 20, alignCenter: 26 },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function computeRsEc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j += 1) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function buildFormatBits(ecLevelBits: number, maskId: number): number {
  const data = (ecLevelBits << 3) | maskId;
  let rem = data << 10;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function encodeBytes(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = spec.dataCodewords * 8;
  const terminatorLen = Math.min(4, maxBits - bits.length);
  pushBits(0, terminatorLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = new Uint8Array(spec.dataCodewords);
  let idx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
    codewords[idx++] = byte;
  }
  const pads = [0xec, 0x11];
  let p = 0;
  while (idx < spec.dataCodewords) {
    codewords[idx++] = pads[p % 2];
    p += 1;
  }

  const ec = computeRsEc(codewords, spec.ecCodewords);
  const full = new Uint8Array(codewords.length + ec.length);
  full.set(codewords, 0);
  full.set(ec, codewords.length);
  return full;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const utf8 = new TextEncoder().encode(text);
  const spec = VERSIONS.find((v) => utf8.length + 2 <= v.dataCodewords);
  if (!spec) {
    throw new Error(`QR payload too long (${utf8.length} bytes; max 78).`);
  }

  const n = spec.size;
  const modules: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const reserved: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  const setModule = (r: number, c: number, dark: boolean, isRes = true) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    modules[r][c] = dark;
    if (isRes) reserved[r][c] = true;
  };

  const placeFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const inBounds = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setModule(top + r, left + c, inBounds && (border || center));
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  if (spec.alignCenter !== null) {
    const a = spec.alignCenter;
    for (let r = -2; r <= 2; r += 1) {
      for (let c = -2; c <= 2; c += 1) {
        const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
        setModule(a + r, a + c, dark);
      }
    }
  }

  for (let i = 8; i < n - 8; i += 1) {
    setModule(6, i, i % 2 === 0);
    setModule(i, 6, i % 2 === 0);
  }
  setModule(n - 8, 8, true); // Dark module

  // Reserve format info strips
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][n - 1 - i] = true;
    reserved[n - 1 - i][8] = true;
  }

  const allCodewords = encodeBytes(utf8, spec);
  let bitIndex = 0;
  const totalBits = allCodewords.length * 8;
  let upward = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let i = 0; i < n; i += 1) {
      const r = upward ? n - 1 - i : i;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (reserved[r][c]) continue;
        let dark = false;
        if (bitIndex < totalBits) {
          dark = ((allCodewords[bitIndex >> 3] >> (7 - (bitIndex & 7))) & 1) === 1;
          bitIndex += 1;
        }
        if ((r + c) % 2 === 0) dark = !dark; // Mask pattern 0
        modules[r][c] = dark;
      }
    }
    upward = !upward;
  }

  // Write 15-bit BCH format info for EC Level L (0b01) + Mask 0 (0b000)
  const format = buildFormatBits(0b01, 0b000);
  for (let i = 0; i < 15; i += 1) {
    const bit = ((format >> i) & 1) === 1;
    if (i < 6) modules[i][8] = bit;
    else if (i < 8) modules[i + 1][8] = bit;
    else modules[n - 15 + i][8] = bit;

    if (i < 8) modules[8][n - 1 - i] = bit;
    else if (i < 9) modules[8][15 - i] = bit;
    else modules[8][14 - i] = bit;
  }

  return modules;
}

export function qrMatrixToSvgPath(
  matrix: boolean[][],
  quietZone = 4
): { viewBox: string; size: number; path: string } {
  const n = matrix.length;
  const size = n + quietZone * 2;
  const parts: string[] = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (matrix[r][c]) {
        parts.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }
  return {
    viewBox: `0 0 ${size} ${size}`,
    size,
    path: parts.join(''),
  };
}
