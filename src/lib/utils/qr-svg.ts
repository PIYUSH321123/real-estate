/**
 * Pure TypeScript ISO-18004 QR Code (ECC Level L, Byte Mode, Versions 1-10) SVG generator.
 * Produces crisp, scannable SVG markup with embedded target URL metadata (<title>/<desc>).
 */

// ISO-18004 ECC Level L block specifications for Versions 1-10
interface QrBlockSpec {
  version: number;
  size: number;
  maxByteChars: number;
  g1Blocks: number;
  g1Data: number;
  g2Blocks: number;
  g2Data: number;
  ecPerBlock: number;
  alignment: number[];
}

const QR_VERSIONS_L: QrBlockSpec[] = [
  { version: 1, size: 21, maxByteChars: 17, g1Blocks: 1, g1Data: 19, g2Blocks: 0, g2Data: 0, ecPerBlock: 7, alignment: [] },
  { version: 2, size: 25, maxByteChars: 32, g1Blocks: 1, g1Data: 34, g2Blocks: 0, g2Data: 0, ecPerBlock: 10, alignment: [6, 18] },
  { version: 3, size: 29, maxByteChars: 53, g1Blocks: 1, g1Data: 55, g2Blocks: 0, g2Data: 0, ecPerBlock: 15, alignment: [6, 22] },
  { version: 4, size: 33, maxByteChars: 78, g1Blocks: 1, g1Data: 80, g2Blocks: 0, g2Data: 0, ecPerBlock: 20, alignment: [6, 26] },
  { version: 5, size: 37, maxByteChars: 106, g1Blocks: 1, g1Data: 108, g2Blocks: 0, g2Data: 0, ecPerBlock: 26, alignment: [6, 30] },
  { version: 6, size: 41, maxByteChars: 134, g1Blocks: 2, g1Data: 68, g2Blocks: 0, g2Data: 0, ecPerBlock: 18, alignment: [6, 34] },
  { version: 7, size: 45, maxByteChars: 154, g1Blocks: 2, g1Data: 78, g2Blocks: 0, g2Data: 0, ecPerBlock: 20, alignment: [6, 22, 38] },
  { version: 8, size: 49, maxByteChars: 192, g1Blocks: 2, g1Data: 97, g2Blocks: 0, g2Data: 0, ecPerBlock: 24, alignment: [6, 24, 42] },
  { version: 9, size: 53, maxByteChars: 230, g1Blocks: 2, g1Data: 116, g2Blocks: 0, g2Data: 0, ecPerBlock: 30, alignment: [6, 26, 46] },
  { version: 10, size: 57, maxByteChars: 271, g1Blocks: 2, g1Data: 68, g2Blocks: 2, g2Data: 69, ecPerBlock: 18, alignment: [6, 28, 50] },
];

// GF(256) log/exp tables with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

function encodeBits(input: string, spec: QrBlockSpec): Uint8Array {
  const bytes = new TextEncoder().encode(input);
  const totalDataCodewords = spec.g1Blocks * spec.g1Data + spec.g2Blocks * spec.g2Data;
  const bitBuf: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bitBuf.push((val >>> i) & 1);
  };

  // Mode 0100 (Byte), count 8 bits for V1-9 or 16 bits for V10+
  pushBits(0b0100, 4);
  pushBits(bytes.length, spec.version >= 10 ? 16 : 8);
  for (const b of bytes) pushBits(b, 8);

  // Terminator + byte alignment
  const maxBits = totalDataCodewords * 8;
  for (let i = 0; i < 4 && bitBuf.length < maxBits; i++) bitBuf.push(0);
  while (bitBuf.length % 8 !== 0) bitBuf.push(0);

  const dataBytes = new Uint8Array(totalDataCodewords);
  for (let i = 0; i < bitBuf.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bitBuf[i * 8 + b];
    dataBytes[i] = byte;
  }
  const padBytes = [0xec, 0x11];
  for (let i = bitBuf.length / 8, p = 0; i < totalDataCodewords; i++, p++) {
    dataBytes[i] = padBytes[p % 2];
  }

  // Split into blocks + compute RS EC + interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let b = 0; b < spec.g1Blocks; b++) {
    const blk = dataBytes.slice(offset, offset + spec.g1Data);
    offset += spec.g1Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsRemainder(blk, spec.ecPerBlock));
  }
  for (let b = 0; b < spec.g2Blocks; b++) {
    const blk = dataBytes.slice(offset, offset + spec.g2Data);
    offset += spec.g2Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsRemainder(blk, spec.ecPerBlock));
  }

  const out: number[] = [];
  const maxDataLen = Math.max(spec.g1Data, spec.g2Data);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const ec of ecBlocks) out.push(ec[i]);
  }
  return new Uint8Array(out);
}

function buildMatrix(spec: QrBlockSpec, codewords: Uint8Array): boolean[][] {
  const n = spec.size;
  const grid: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
  const reserved: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));

  const setFixed = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      grid[r][c] = val;
      reserved[r][c] = true;
    }
  };

  // Finder patterns + separators
  const placeFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onRing = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFixed(r, c, inOuter && (onRing || inInner));
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setFixed(6, i, i % 2 === 0);
    setFixed(i, 6, i % 2 === 0);
  }

  // Dark module
  setFixed(n - 8, 8, true);

  // Alignment patterns
  const centers = spec.alignment;
  for (const r0 of centers) {
    for (const c0 of centers) {
      if (reserved[r0][c0]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const val = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setFixed(r0 + dr, c0 + dc, val);
        }
      }
    }
  }

  // Reserve format info areas
  for (let i = 0; i <= 8; i++) {
    if (!reserved[8][i]) reserved[8][i] = true;
    if (!reserved[i][8]) reserved[i][8] = true;
  }
  for (let i = n - 8; i < n; i++) {
    if (!reserved[8][i]) reserved[8][i] = true;
    if (!reserved[i][8]) reserved[i][8] = true;
  }

  // Reserve & write Version info for V7+
  if (spec.version >= 7) {
    let rem = spec.version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const vBits = (spec.version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >>> i) & 1) === 1;
      const a = n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFixed(a, b, bit);
      setFixed(b, a, bit);
    }
  }

  // Place data bits in zig-zag columns
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) {
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? n - 1 - vert : vert;
        if (!reserved[r][c] && bitIdx < totalBits) {
          const byte = codewords[bitIdx >>> 3];
          grid[r][c] = ((byte >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
      }
    }
  }

  // Try mask patterns 0..7 and select lowest penalty
  const writeFormat = (m: boolean[][], mask: number) => {
    // ECC Level L = 01
    const data = (0b01 << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const bit = ((bits >>> i) & 1) === 1;
      if (i < 6) m[i][8] = bit;
      else if (i < 8) m[i + 1][8] = bit;
      else m[n - 15 + i][8] = bit;

      if (i < 8) m[8][n - 1 - i] = bit;
      else if (i < 9) m[8][15 - i] = bit;
      else m[8][14 - i] = bit;
    }
  };

  const applyMask = (mask: number): boolean[][] => {
    const copy = grid.map((row) => [...row]);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (reserved[r][c]) continue;
        let invert = false;
        switch (mask) {
          case 0: invert = (r + c) % 2 === 0; break;
          case 1: invert = r % 2 === 0; break;
          case 2: invert = c % 3 === 0; break;
          case 3: invert = (r + c) % 3 === 0; break;
          case 4: invert = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; break;
          case 5: invert = ((r * c) % 2) + ((r * c) % 3) === 0; break;
          case 6: invert = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; break;
          default: invert = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; break;
        }
        if (invert) copy[r][c] = !copy[r][c];
      }
    }
    writeFormat(copy, mask);
    return copy;
  };

  const scorePenalty = (m: boolean[][]): number => {
    let score = 0;
    for (let r = 0; r < n; r++) {
      let runLen = 1;
      for (let c = 1; c < n; c++) {
        if (m[r][c] === m[r][c - 1]) runLen++;
        else {
          if (runLen >= 5) score += 3 + (runLen - 5);
          runLen = 1;
        }
      }
      if (runLen >= 5) score += 3 + (runLen - 5);
    }
    for (let c = 0; c < n; c++) {
      let runLen = 1;
      for (let r = 1; r < n; r++) {
        if (m[r][c] === m[r - 1][c]) runLen++;
        else {
          if (runLen >= 5) score += 3 + (runLen - 5);
          runLen = 1;
        }
      }
      if (runLen >= 5) score += 3 + (runLen - 5);
    }
    return score;
  };

  let best = applyMask(0);
  let bestScore = scorePenalty(best);
  for (let mask = 1; mask < 8; mask++) {
    const candidate = applyMask(mask);
    const s = scorePenalty(candidate);
    if (s < bestScore) {
      bestScore = s;
      best = candidate;
    }
  }
  return best;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface GeneratedQrSvg {
  size: number;
  viewBox: string;
  pathData: string;
  svgString: string;
}

/**
 * Encodes a URL or short string into a scannable QR SVG with embedded URL metadata.
 */
export function generateQrSvg(text: string, quietZone = 2): GeneratedQrSvg | null {
  const bytesLen = new TextEncoder().encode(text).length;
  const spec = QR_VERSIONS_L.find((v) => v.maxByteChars >= bytesLen);
  if (!spec || bytesLen === 0) return null;

  const codewords = encodeBits(text, spec);
  const matrix = buildMatrix(spec, codewords);
  const totalSize = spec.size + quietZone * 2;
  const segments: string[] = [];

  for (let r = 0; r < spec.size; r++) {
    for (let c = 0; c < spec.size; c++) {
      if (matrix[r][c]) {
        segments.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }

  const pathData = segments.join("");
  const viewBox = `0 0 ${totalSize} ${totalSize}`;
  const safeUrl = escapeXml(text);
  const svgString = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" shape-rendering="crispEdges" role="img" aria-label="QR Code for ${safeUrl}">`,
    `  <title>${safeUrl}</title>`,
    `  <desc>Scannable QR code pointing to ${safeUrl}</desc>`,
    `  <rect width="100%" height="100%" fill="#ffffff"/>`,
    `  <path d="${pathData}" fill="#14211C"/>`,
    `</svg>`,
  ].join("\n");

  return { size: totalSize, viewBox, pathData, svgString };
}
