/**
 * LAYER    domain/interfaces
 * ROLE     Pollution photo storage port (task 015, ADR 0010). PgPhotoRepository keeps the bytes in Postgres; an object
 *          storage adapter could replace it without touching use cases or the API.
 * RULES    Lists and metadata reads never load the bytes; only read() does. save() checks the per-session limit and
 *          the global byte budget in the same transaction as the insert, and puts a not-flagged session into the
 *          moderation queue (a photo is a pollution report, Q-011).
 */
import type { PhotoMimeType } from '../services/imageInspection';

export interface IPhotoMeta {
  id: string;
  surfSessionId: string;
  mimeType: PhotoMimeType;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
  createdAt: Date;
}

export interface IPhotoAccess {
  photo: IPhotoMeta;
  /** null once the owner's account was purged (GDPR). */
  ownerId: string | null;
  spot: { countryCode: string; adminAreaCode: string };
}

export type PhotoSaveOutcome = 'saved' | 'session_full' | 'storage_full';

export interface IPhotoStore {
  save(photo: IPhotoMeta & { data: Buffer }, limits: { perSession: number; budgetBytes: number }): Promise<PhotoSaveOutcome>;
  listForSession(surfSessionId: string): Promise<IPhotoMeta[]>;
  countForSession(surfSessionId: string): Promise<number>;
  /** Metadata + who may see it, without the bytes. */
  findAccess(photoId: string): Promise<IPhotoAccess | null>;
  readData(photoId: string): Promise<Buffer | null>;
  delete(photoId: string): Promise<boolean>;
  usedBytes(): Promise<number>;
}
