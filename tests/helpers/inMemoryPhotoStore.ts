/**
 * TEST HELPER  In-memory IPhotoStore (task 015): same rules as PgPhotoRepository - per-session limit and global budget
 * checked before the insert, a not-flagged session queued for review (recorded in `flagged`), metadata reads
 * without the bytes. Tests register each session's owner and spot region in `sessions`.
 */
import type { IPhotoAccess, IPhotoMeta, IPhotoStore, PhotoSaveOutcome } from '../../src/domain/interfaces/IPhotoStore';

export class InMemoryPhotoStore implements IPhotoStore {
  readonly rows: (IPhotoMeta & { data: Buffer })[] = [];
  readonly sessions = new Map<string, { ownerId: string | null; spot: { countryCode: string; adminAreaCode: string } }>();
  readonly flagged = new Set<string>();

  async save(photo: IPhotoMeta & { data: Buffer }, limits: { perSession: number; budgetBytes: number }): Promise<PhotoSaveOutcome> {
    if (this.rows.filter((row) => row.surfSessionId === photo.surfSessionId).length >= limits.perSession) return 'session_full';
    if ((await this.usedBytes()) + photo.bytes > limits.budgetBytes) return 'storage_full';
    this.rows.push({ ...photo });
    this.flagged.add(photo.surfSessionId);
    return 'saved';
  }

  async listForSession(surfSessionId: string): Promise<IPhotoMeta[]> {
    return this.rows.filter((row) => row.surfSessionId === surfSessionId).map(({ data: _data, ...meta }) => meta);
  }

  async countForSession(surfSessionId: string): Promise<number> {
    return this.rows.filter((row) => row.surfSessionId === surfSessionId).length;
  }

  async findAccess(photoId: string): Promise<IPhotoAccess | null> {
    const row = this.rows.find((item) => item.id === photoId);
    const session = row && this.sessions.get(row.surfSessionId);
    if (!row || !session) return null;
    const { data: _data, ...photo } = row;
    return { photo, ownerId: session.ownerId, spot: session.spot };
  }

  async readData(photoId: string): Promise<Buffer | null> {
    return this.rows.find((row) => row.id === photoId)?.data ?? null;
  }

  async delete(photoId: string): Promise<boolean> {
    const index = this.rows.findIndex((row) => row.id === photoId);
    if (index < 0) return false;
    this.rows.splice(index, 1);
    return true;
  }

  async usedBytes(): Promise<number> {
    return this.rows.reduce((sum, row) => sum + row.bytes, 0);
  }
}
