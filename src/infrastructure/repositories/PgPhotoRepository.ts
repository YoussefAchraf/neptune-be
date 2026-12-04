/**
 * LAYER    infrastructure/repositories
 * ROLE     IPhotoStore on Postgres bytea (task 015, ADR 0010; the ADR calls it PgPhotoStore - renamed for the
 *          Pg<Thing>Repository lint rule).
 * RULES    save() runs in one transaction under a transaction-level advisory lock, so concurrent uploads cannot
 *          pass the per-session limit or the global budget together. Every read except readData() selects the
 *          metadata columns only.
 */
import type { IPhotoAccess, IPhotoMeta, IPhotoStore, PhotoSaveOutcome } from '../../domain/interfaces/IPhotoStore';
import type { PhotoMimeType } from '../../domain/services/imageInspection';
import type { PrismaClient } from '../../generated/prisma/client';

/** Arbitrary constant key of pg_advisory_xact_lock for photo inserts. */
const PHOTO_LOCK_KEY = 15_015;

const META = { id: true, surfSessionId: true, mimeType: true, width: true, height: true, bytes: true, sha256: true, createdAt: true } as const;

type MetaRow = Omit<IPhotoMeta, 'mimeType'> & { mimeType: string };
const toMeta = (row: MetaRow): IPhotoMeta => ({ ...row, mimeType: row.mimeType as PhotoMimeType });

export class PgPhotoRepository implements IPhotoStore {
  constructor(private readonly prisma: PrismaClient) {}

  async save(photo: IPhotoMeta & { data: Buffer }, limits: { perSession: number; budgetBytes: number }): Promise<PhotoSaveOutcome> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PHOTO_LOCK_KEY})`;
      if ((await tx.sessionPhoto.count({ where: { surfSessionId: photo.surfSessionId } })) >= limits.perSession) return 'session_full';
      const used = (await tx.sessionPhoto.aggregate({ _sum: { bytes: true } }))._sum.bytes ?? 0;
      if (used + photo.bytes > limits.budgetBytes) return 'storage_full';
      await tx.sessionPhoto.create({ data: { ...photo, data: new Uint8Array(photo.data) } });
      await tx.surfSession.updateMany({ where: { id: photo.surfSessionId, reviewStatus: 'not_flagged' }, data: { reviewStatus: 'unreviewed' } });
      return 'saved';
    });
  }

  async listForSession(surfSessionId: string): Promise<IPhotoMeta[]> {
    const rows = await this.prisma.sessionPhoto.findMany({ where: { surfSessionId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: META });
    return rows.map(toMeta);
  }

  async countForSession(surfSessionId: string): Promise<number> {
    return this.prisma.sessionPhoto.count({ where: { surfSessionId } });
  }

  async findAccess(photoId: string): Promise<IPhotoAccess | null> {
    const row = await this.prisma.sessionPhoto.findUnique({
      where: { id: photoId },
      select: { ...META, surfSession: { select: { userId: true, spot: { select: { countryCode: true, adminAreaCode: true } } } } },
    });
    if (!row) return null;
    const { surfSession, ...meta } = row;
    return { photo: toMeta(meta), ownerId: surfSession.userId, spot: surfSession.spot };
  }

  async readData(photoId: string): Promise<Buffer | null> {
    const row = await this.prisma.sessionPhoto.findUnique({ where: { id: photoId }, select: { data: true } });
    return row ? Buffer.from(row.data) : null;
  }

  async delete(photoId: string): Promise<boolean> {
    const { count } = await this.prisma.sessionPhoto.deleteMany({ where: { id: photoId } });
    return count === 1;
  }

  async usedBytes(): Promise<number> {
    return (await this.prisma.sessionPhoto.aggregate({ _sum: { bytes: true } }))._sum.bytes ?? 0;
  }
}
