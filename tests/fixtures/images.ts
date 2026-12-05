/**
 * TEST FIXTURES  Tiny hand-built images for the photo checks (task 015, ADR 0010). Each carries personal metadata
 * like a phone photo - an Exif segment / chunk with a GPS position, XMP - so the tests can prove the stored bytes
 * keep none of it. The pixel data is not decodable (the parser reads headers only).
 */
const segment = (marker: number, payload: Buffer): Buffer => {
  const head = Buffer.alloc(4);
  head[0] = 0xff;
  head[1] = marker;
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
};

export const GPS_TEXT = 'GPSLatitude 43.4832 N GPSLongitude 1.5586 W';

export function jpegWithGps(width = 1280, height = 960): Buffer {
  const sof = Buffer.alloc(15);
  sof[0] = 8;
  sof.writeUInt16BE(height, 1);
  sof.writeUInt16BE(width, 3);
  sof[5] = 3;
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
    segment(0xe1, Buffer.from(`Exif\0\0MM${GPS_TEXT}`, 'latin1')),
    segment(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>GPS</x:xmpmeta>', 'latin1')),
    segment(0xdb, Buffer.alloc(67, 1)),
    segment(0xc0, sof),
    segment(0xda, Buffer.from([3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0])),
    Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]),
  ]);
}

const chunk = (name: string, payload: Buffer): Buffer => {
  const head = Buffer.alloc(8);
  head.write(name, 0, 'latin1');
  head.writeUInt32LE(payload.length, 4);
  return Buffer.concat([head, payload, payload.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
};

const riff = (chunks: Buffer[]): Buffer => {
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  head.write('WEBP', 8, 'latin1');
  return Buffer.concat([head, body]);
};

/** Extended WebP (VP8X) with EXIF and XMP chunks around a lossless VP8L bitstream. */
export function webpWithGps(width = 1280, height = 853): Buffer {
  const vp8x = Buffer.alloc(10);
  vp8x[0] = 0x08 | 0x04; // EXIF + XMP flags
  vp8x.writeUIntLE(width - 1, 4, 3);
  vp8x.writeUIntLE(height - 1, 7, 3);
  const vp8l = Buffer.alloc(9, 7);
  vp8l[0] = 0x2f;
  vp8l.writeUInt32LE(((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14), 1);
  return riff([chunk('VP8X', vp8x), chunk('EXIF', Buffer.from(`MM${GPS_TEXT}`, 'latin1')), chunk('VP8L', vp8l), chunk('XMP ', Buffer.from('<x:xmpmeta>GPS</x:xmpmeta>', 'latin1'))]);
}

/** Simple lossy WebP (VP8 key frame header). */
export function webpLossy(width = 640, height = 480): Buffer {
  const vp8 = Buffer.alloc(20, 0);
  vp8[3] = 0x9d;
  vp8[4] = 0x01;
  vp8[5] = 0x2a;
  vp8.writeUInt16LE(width, 6);
  vp8.writeUInt16LE(height, 8);
  return riff([chunk('VP8 ', vp8)]);
}
