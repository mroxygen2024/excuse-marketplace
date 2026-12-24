import { Prisma, type Category, type PrismaClient } from '@prisma/client';

export interface ExcuseDto {
  id: string;
  title: string;
  description: string;
  category: Category;
  createdAt: string;
  votes: number;
  voted: boolean;
}
export type Sort = 'trending' | 'top' | 'latest';

interface Row {
  id: string;
  title: string;
  description: string;
  category: Category;
  createdAt: Date;
  votes: number;
  voted: boolean;
}

const ORDER: Record<Sort, Prisma.Sql> = {
  latest: Prisma.sql`e."createdAt" DESC`,
  top: Prisma.sql`votes DESC, e."createdAt" DESC`,
  // Votes decayed by age. createdAt is stored as UTC.
  trending: Prisma.sql`(COUNT(v.id) + 1) / POWER(GREATEST(EXTRACT(EPOCH FROM ((now() AT TIME ZONE 'UTC') - e."createdAt")) / 3600, 0) + 12, 1.2) DESC, e."createdAt" DESC`,
};

export async function queryExcuses(
  db: PrismaClient,
  opts: { sort: Sort; limit: number; offset?: number; category?: Category; id?: string; viewerId?: string },
): Promise<ExcuseDto[]> {
  const where: Prisma.Sql[] = [Prisma.sql`TRUE`];
  if (opts.category) where.push(Prisma.sql`e.category::text = ${opts.category}`);
  if (opts.id) where.push(Prisma.sql`e.id = ${opts.id}`);
  // Only public columns are selected: author identity never leaves the database.
  const rows = await db.$queryRaw<Row[]>`
    SELECT e.id, e.title, e.description, e.category, e."createdAt",
           COUNT(v.id)::int AS votes,
           COALESCE(BOOL_OR(v."userId" = ${opts.viewerId ?? ''}), FALSE) AS voted
    FROM "Excuse" e LEFT JOIN "Vote" v ON v."excuseId" = e.id
    WHERE ${Prisma.join(where, ' AND ')}
    GROUP BY e.id
    ORDER BY ${ORDER[opts.sort]}
    LIMIT ${opts.limit} OFFSET ${opts.offset ?? 0}`;
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
}
