/**
 * LAYER    domain/services (pure functions, no I/O, no dependency)
 * ROLE     Image checks of ADR 0010 (task 015): magic bytes must match the declared type, dimensions are read
 *          from the header, and metadata is stripped before storage - JPEG APP1 (Exif / XMP) and APP13 (IPTC)
 *          segments, WebP `EXIF` / `XMP ` chunks (and their VP8X flags). Defense in depth: the browser already
 *          re-encodes through a canvas, which drops EXIF; a hand-made request must not store a GPS position.
 * RULES    Never throws on hostile input: anything unparsable returns null (the caller answers 422).
 */
export const PHOTO_MIME_TYPES = ['image/webp', 'image/jpeg'] as const;
export type PhotoMimeType = (typeof PHOTO_MIME_TYPES)[number];

export interface IImageInfo {
  width: number;
  height: number;
  /** The bytes to store: same image, metadata removed. */
  data: Buffer;
}

const ascii = (buffer: Buffer, offset: number, length: number): string => buffer.toString('latin1', offset, offset + length);

/** Markers without a length field: TEM, RST0-7 (and SOI / EOI). */
const STANDALONE = new Set([0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9]);
/** Start-of-frame markers that carry the dimensions (not DHT C4, JPG C8, DAC CC). */
const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
/** APP1 = Exif / XMP, APP13 = Photoshop IPTC: personal metadata, never stored. */
const STRIPPED_SEGMENTS = new Set([0xe1, 0xed]);

function inspectJpeg(input: Buffer): IImageInfo | null {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8 || input[2] !== 0xff) return null;
  const kept: Buffer[] = [input.subarray(0, 2)];
  let offset = 2;
  let size: { width: number; height: number } | null = null;
  while (offset + 4 <= input.length) {
    if (input[offset] !== 0xff) return null;
    const marker = input[offset + 1] as number;
    if (marker === 0xff) {
      offset += 1; // fill byte
      continue;
    }
    if (STANDALONE.has(marker)) {
      kept.push(input.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }
    const length = input.readUInt16BE(offset + 2);
    if (length < 2 || offset + 2 + length > input.length) return null;
    if (SOF.has(marker)) {
      if (length < 7) return null;
      size = { height: input.readUInt16BE(offset + 5), width: input.readUInt16BE(offset + 7) };
    }
    if (marker === 0xda) {
      kept.push(input.subarray(offset)); // start of scan: the compressed data runs to the end
      return size && size.width > 0 && size.height > 0 ? { ...size, data: Buffer.concat(kept) } : null;
    }
    if (!STRIPPED_SEGMENTS.has(marker)) kept.push(input.subarray(offset, offset + 2 + length));
    offset += 2 + length;
  }
  return null;
}

function webpSize(chunk: string, payload: Buffer): { width: number; height: number } | null {
  if (chunk === 'VP8X' && payload.length >= 10) {
    return { width: payload.readUIntLE(4, 3) + 1, height: payload.readUIntLE(7, 3) + 1 };
  }
  if (chunk === 'VP8 ' && payload.length >= 10 && payload[3] === 0x9d && payload[4] === 0x01 && payload[5] === 0x2a) {
    return { width: payload.readUInt16LE(6) & 0x3fff, height: payload.readUInt16LE(8) & 0x3fff };
  }
  if (chunk === 'VP8L' && payload.length >= 5 && payload[0] === 0x2f) {
    const bits = payload.readUInt32LE(1);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return null;
}

function inspectWebp(input: Buffer): IImageInfo | null {
  if (input.length < 20 || ascii(input, 0, 4) !== 'RIFF' || ascii(input, 8, 4) !== 'WEBP') return null;
  const end = Math.min(input.length, 8 + input.readUInt32LE(4));
  const kept: Buffer[] = [];
  let offset = 12;
  let size: { width: number; height: number } | null = null;
  while (offset + 8 <= end) {
    const chunk = ascii(input, offset, 4);
    const length = input.readUInt32LE(offset + 4);
    const padded = length + (length % 2);
    if (offset + 8 + length > end) return null;
    const payload = input.subarray(offset + 8, offset + 8 + length);
    size ??= webpSize(chunk, payload);
    if (chunk === 'VP8X') {
      const copy = Buffer.from(input.subarray(offset, offset + 8 + padded));
      copy[8] = (copy[8] as number) & ~0x0c; // clear the EXIF (0x08) and XMP (0x04) flags
      kept.push(copy);
    } else if (chunk !== 'EXIF' && chunk !== 'XMP ') {
      kept.push(input.subarray(offset, Math.min(end, offset + 8 + padded)));
    }
    offset += 8 + padded;
  }
  if (!size || size.width <= 0 || size.height <= 0) return null;
  const body = Buffer.concat(kept);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'latin1');
  return { ...size, data: Buffer.concat([header, body]) };
}

/** null = the bytes are not a well-formed image of the declared type. */
export function inspectImage(input: Buffer, mimeType: PhotoMimeType): IImageInfo | null {
  try {
    return mimeType === 'image/jpeg' ? inspectJpeg(input) : inspectWebp(input);
  } catch {
    return null;
  }
}
