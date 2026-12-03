/**
 * LAYER    infrastructure/repositories (ADAPTER - write side of CQRS)
 * ROLE     Implements IEmailTokenRepository with Prisma/Postgres. Maps rows <-> EmailToken entities.
 * RULES    Class name Pg<Thing>Repository (lint). Look-ups by token_hash (unique index); invalidateUnused is one
 *          bounded UPDATE on the (user_id, purpose) index. Raw tokens never reach this class.
 */
import { EmailToken } from '../../domain/entities/EmailToken';
import type { EmailTokenPurpose } from '../../domain/entities/EmailToken';
import type { IEmailTokenRepository } from '../../domain/interfaces/IEmailTokenRepository';
import type { EmailToken as EmailTokenRow, PrismaClient } from '../../generated/prisma/client';

function mapRow(row: EmailTokenRow): EmailToken {
  return EmailToken.fromPersistence({
    id: row.id,
    userId: row.userId,
    purpose: row.purpose,
    tokenHash: row.tokenHash,
    expiresAt: row.expiresAt,
    usedAt: row.usedAt,
    createdAt: row.createdAt,
  });
}

export class PgEmailTokenRepository implements IEmailTokenRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByHash(tokenHash: string): Promise<EmailToken | null> {
    const row = await this.prisma.emailToken.findUnique({ where: { tokenHash } });
    return row ? mapRow(row) : null;
  }

  async save(token: EmailToken): Promise<void> {
    const { id, ...data } = token.toProps();
    await this.prisma.emailToken.upsert({ where: { id }, create: { id, ...data }, update: data });
  }

  async invalidateUnused(userId: string, purpose: EmailTokenPurpose, now: Date): Promise<void> {
    await this.prisma.emailToken.updateMany({ where: { userId, purpose, usedAt: null }, data: { usedAt: now } });
  }
}
