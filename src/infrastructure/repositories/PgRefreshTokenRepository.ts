/**
 * LAYER    infrastructure/repositories (ADAPTER - write side of CQRS)
 * ROLE     Implements IRefreshTokenRepository with Prisma/Postgres (ADR 0008: refresh tokens live in Postgres,
 *          not Redis). Maps rows <-> RefreshToken entities.
 * RULES    Class name Pg<Thing>Repository (lint). Look-ups by token_hash (unique index); revokeFamily is one
 *          bounded UPDATE on the family_id index (revokeAllForUser: on the user_id index). Raw tokens never reach this class.
 */
import { RefreshToken } from '../../domain/entities/RefreshToken';
import type { IRefreshTokenRepository } from '../../domain/interfaces/IRefreshTokenRepository';
import type { PrismaClient, RefreshToken as RefreshTokenRow } from '../../generated/prisma/client';

function mapRow(row: RefreshTokenRow): RefreshToken {
  return RefreshToken.fromPersistence({
    id: row.id,
    userId: row.userId,
    familyId: row.familyId,
    tokenHash: row.tokenHash,
    expiresAt: row.expiresAt,
    rotatedAt: row.rotatedAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
  });
}

export class PgRefreshTokenRepository implements IRefreshTokenRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByHash(tokenHash: string): Promise<RefreshToken | null> {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    return row ? mapRow(row) : null;
  }

  async save(token: RefreshToken): Promise<void> {
    const { id, ...data } = token.toProps();
    await this.prisma.refreshToken.upsert({ where: { id }, create: { id, ...data }, update: data });
  }

  async revokeFamily(familyId: string, now: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: now } });
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
  }
}
