import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { SignJWT, jwtVerify } from 'jose';
import type { Config } from '../config.js';

const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

export function createSessions(db: PrismaClient, config: Config) {
  // Serialises rotate / revoke per session family, so a revocation can never miss
  // a token that a concurrent rotation is in the middle of inserting.
  const lockFamily = (tx: Prisma.TransactionClient, familyId: string) =>
    tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${familyId}))`;

  const revokeIn = (tx: Prisma.TransactionClient, familyId: string) =>
    tx.refreshSession.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });

  async function insert(tx: Prisma.TransactionClient, userId: string, familyId: string) {
    const token = randomBytes(32).toString('base64url');
    const row = await tx.refreshSession.create({
      data: { userId, familyId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + config.refreshTtlMs) },
    });
    return { token, id: row.id };
  }

  return {
    async start(userId: string) {
      const familyId = randomUUID();
      const { token } = await insert(db, userId, familyId);
      return { refreshToken: token, familyId, userId };
    },

    async rotate(presented: string) {
      const found = await db.refreshSession.findUnique({ where: { tokenHash: hashToken(presented) } });
      if (!found) return { status: 'invalid' as const };
      // The revocation must commit, so this returns a status instead of throwing.
      return db.$transaction(async (tx) => {
        await lockFamily(tx, found.familyId);
        const current = await tx.refreshSession.findUniqueOrThrow({ where: { id: found.id } });
        if (current.revokedAt) {
          await revokeIn(tx, current.familyId);
          return { status: 'reused' as const };
        }
        if (current.expiresAt <= new Date()) return { status: 'invalid' as const };
        const next = await insert(tx, current.userId, current.familyId);
        await tx.refreshSession.update({
          where: { id: current.id },
          data: { revokedAt: new Date(), replacedById: next.id },
        });
        return { status: 'ok' as const, refreshToken: next.token, familyId: current.familyId, userId: current.userId };
      });
    },

    async revokeFamily(familyId: string) {
      await db.$transaction(async (tx) => {
        await lockFamily(tx, familyId);
        await revokeIn(tx, familyId);
      });
    },

    async familyOfToken(presented: string) {
      const row = await db.refreshSession.findUnique({ where: { tokenHash: hashToken(presented) } });
      return row?.familyId ?? null;
    },

    async isActive(familyId: string) {
      const n = await db.refreshSession.count({
        where: { familyId, revokedAt: null, expiresAt: { gt: new Date() } },
      });
      return n > 0;
    },

    signAccess(userId: string, familyId: string) {
      return new SignJWT({ sid: familyId })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(userId)
        .setIssuer('excuse-marketplace')
        .setAudience('excuse-marketplace')
        .setIssuedAt()
        .setExpirationTime(`${config.accessTtl}s`)
        .sign(config.accessSecret);
    },

    async verifyAccess(jwt: string) {
      try {
        const { payload } = await jwtVerify(jwt, config.accessSecret, {
          algorithms: ['HS256'],
          issuer: 'excuse-marketplace',
          audience: 'excuse-marketplace',
        });
        return { userId: payload.sub!, familyId: String(payload.sid), expiresAt: payload.exp! * 1000 };
      } catch {
        return null;
      }
    },

    csrfToken(familyId: string) {
      return createHmac('sha256', config.csrfSecret).update(familyId).digest('base64url');
    },

    csrfMatches(familyId: string, presented: string) {
      const a = Buffer.from(this.csrfToken(familyId));
      const b = Buffer.from(presented);
      return a.length === b.length && timingSafeEqual(a, b);
    },
  };
}
export type Sessions = ReturnType<typeof createSessions>;
