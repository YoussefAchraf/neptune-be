/**
 * TEST UNIT  Photo header parser and metadata stripper (task 015, ADR 0010): dimensions from JPEG / WebP headers,
 * magic bytes must match the declared type, hostile input returns null, and no Exif / XMP / GPS byte survives.
 */
import { inspectImage } from '../../src/domain/services/imageInspection';
import { GPS_TEXT, jpegWithGps, webpLossy, webpWithGps } from '../fixtures/images';

const hasText = (data: Buffer, text: string): boolean => data.includes(Buffer.from(text, 'latin1'));

it('reads JPEG dimensions and strips the Exif and XMP segments', () => {
  const input = jpegWithGps(1280, 960);
  expect(hasText(input, GPS_TEXT)).toBe(true);
  const info = inspectImage(input, 'image/jpeg');
  expect(info).toMatchObject({ width: 1280, height: 960 });
  expect(hasText(info?.data ?? Buffer.alloc(0), 'GPS')).toBe(false);
  expect(hasText(info?.data ?? Buffer.alloc(0), 'Exif')).toBe(false);
  expect(info?.data.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
  expect(info?.data.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));
  expect(hasText(info?.data ?? Buffer.alloc(0), 'JFIF')).toBe(true);
});

it('reads extended WebP dimensions, drops EXIF / XMP chunks and their flags, and fixes the RIFF size', () => {
  const info = inspectImage(webpWithGps(1280, 853), 'image/webp');
  expect(info).toMatchObject({ width: 1280, height: 853 });
  const data = info?.data ?? Buffer.alloc(0);
  expect(hasText(data, 'GPS')).toBe(false);
  expect(hasText(data, 'EXIF')).toBe(false);
  expect(data.readUInt32LE(4)).toBe(data.length - 8);
  expect((data[20] as number) & 0x0c).toBe(0);
  expect(inspectImage(data, 'image/webp')).toMatchObject({ width: 1280, height: 853 });
});

it('reads a lossy WebP header', () => {
  expect(inspectImage(webpLossy(640, 480), 'image/webp')).toMatchObject({ width: 640, height: 480 });
});

it('refuses a type mismatch, truncated or random bytes', () => {
  expect(inspectImage(jpegWithGps(), 'image/webp')).toBeNull();
  expect(inspectImage(webpWithGps(), 'image/jpeg')).toBeNull();
  expect(inspectImage(jpegWithGps().subarray(0, 40), 'image/jpeg')).toBeNull();
  expect(inspectImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/jpeg')).toBeNull();
  expect(inspectImage(Buffer.alloc(0), 'image/webp')).toBeNull();
  const broken = webpWithGps();
  broken.writeUInt32LE(0xffffff, 16); // chunk length past the end
  expect(inspectImage(broken, 'image/webp')).toBeNull();
});
