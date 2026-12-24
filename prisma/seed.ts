import { PrismaClient, type Category } from '@prisma/client';

const db = new PrismaClient();

const excuses: [string, string, Category, number][] = [
  ['My Wi-Fi needed emotional support', 'It was going through a lot of packet loss. I could not just leave it like that and walk into a lecture.', 'LATE_TO_CLASS', 27],
  ['I was debugging my sleep schedule', 'Found an off-by-eight-hours error. The fix is still in progress and I cannot reproduce "morning".', 'LATE_TO_CLASS', 41],
  ['It worked yesterday', 'My code worked yesterday. Apparently, yesterday was special.', 'CODING', 38],
  ['Time management research', 'I missed class because I was watching a tutorial on time management. It had eleven parts.', 'LATE_TO_CLASS', 33],
  ['My laptop chose aviation', 'My laptop decided to pursue a career in aviation. The first flight was short and ended at the floor.', 'GENERAL', 19],
  ['Confidence not found', "The assignment was ready, but my confidence wasn't. We agreed to submit together or not at all.", 'ASSIGNMENTS', 22],
  ['Git rejected me', 'Git rejected my assignment, and I took it personally. "Non-fast-forward" felt like a comment on my life.', 'ASSIGNMENTS', 29],
  ['A meeting about meetings', 'I was attending a meeting about reducing meetings. It ran long, so we scheduled a follow-up.', 'MEETINGS', 36],
  ['Creative differences', 'My alarm clock and I have creative differences. It wants noise; I am going for a quieter piece.', 'LATE_TO_CLASS', 16],
  ['Deployed myself to production', 'I accidentally deployed myself to production. Nobody has worked out how to roll me back.', 'CODING', 45],
  ['Muted since Tuesday', 'I did join the standup. I gave a full, moving update on mute and then left feeling great.', 'MEETINGS', 14],
  ['The semicolon incident', 'One missing semicolon took four hours to find. It was in the file I swore I had already checked.', 'CODING', 11],
  ['Scenic route by accident', 'The bus and I disagreed about which stop was mine. The bus had more experience and won.', 'LATE_TO_CLASS', 8],
  ['My plant had a deadline', 'My desk plant needed sunlight urgently, and it does not know how to walk to the window.', 'GENERAL', 5],
  ['I studied the wrong universe', 'In that timeline I passed. This exam appears to be from a neighbouring one with more chapters.', 'EXAMS', 31],
  ['My pen had stage fright', 'It wrote perfectly at home. In front of an audience of one exam paper, it simply froze.', 'EXAMS', 18],
  ['247 unread messages', 'I opened the group chat, saw 247 unread messages, and respectfully closed it again.', 'GROUP_WORK', 40],
  ['We all thought it was Sam', 'Everyone was sure Sam was doing the slides. There is no Sam in our group.', 'GROUP_WORK', 34],
];

async function main() {
  // Seed accounts exist only to own data. Their subjects can never match a Google sign-in.
  await db.user.createMany({
    data: Array.from({ length: 45 }, (_, i) => ({
      googleSubject: `seed:${i}`,
      email: `seed${i}@example.invalid`,
      displayName: `Seed ${i}`,
    })),
    skipDuplicates: true,
  });
  const users = await db.user.findMany({ where: { googleSubject: { startsWith: 'seed:' } } });
  // Safe to re-run: only samples that are missing get added.
  const present = new Set((await db.excuse.findMany({ select: { title: true } })).map((e) => e.title));
  let added = 0;
  for (const [i, [title, description, category, votes]] of excuses.entries()) {
    if (present.has(title)) continue;
    added += 1;
    await db.excuse.create({
      data: {
        title,
        description,
        category,
        authorId: users[i]!.id,
        createdAt: new Date(Date.now() - (i + 1) * 5 * 3_600_000),
        votes: { create: users.slice(0, votes).map((u) => ({ userId: u.id })) },
      },
    });
  }
  console.log(`Seeded ${added} excuses.`);
}

main().finally(() => db.$disconnect());
