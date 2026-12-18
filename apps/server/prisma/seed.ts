// Demo data only. Never imported by production code paths.
import { randomBytes, scryptSync } from 'node:crypto';
import { PrismaClient, type SourceType } from '@prisma/client';

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)]!;
const PAGES = ['/', '/pricing', '/blog', '/blog/hello-world', '/docs', '/contact'];
const BROWSERS = ['Chrome', 'Safari', 'Firefox', 'Edge'];
const OSES = ['Windows', 'macOS', 'Android', 'iOS', 'Linux'];
const DEVICES = ['desktop', 'mobile', 'tablet'];
const SOURCES: { type: SourceType; name: string | null; host: string | null }[] = [
  { type: 'DIRECT', name: null, host: null },
  { type: 'SEARCH', name: 'google', host: 'google.com' },
  { type: 'SOCIAL', name: 'twitter', host: 't.co' },
  { type: 'REFERRAL', name: 'news.example.org', host: 'news.example.org' },
];

async function main() {
  const email = 'demo@example.com';
  // Re-runnable: replaces the previous demo user (cascades to memberships).
  await prisma.user.deleteMany({ where: { email } });
  await prisma.website.deleteMany({ where: { domain: 'demo.local' } });
  const user = await prisma.user.create({
    data: { email, name: 'Demo User', passwordHash: hashPassword('demo12345') },
  });
  const website = await prisma.website.create({
    data: {
      name: 'Demo Site',
      domain: 'demo.local',
      allowedDomains: [],
      trackingId: 'pa_demoSeed00000001',
      members: { create: { userId: user.id, role: 'OWNER' } },
    },
  });

  const now = Date.now();
  const DAY = 86_400_000;
  const stats = new Map<string, { pageviews: number; visits: number; events: number }>();

  for (let d = 13; d >= 0; d--) {
    const sessionsToday = 8 + Math.floor(Math.random() * 15);
    for (let i = 0; i < sessionsToday; i++) {
      const startedAt = new Date(now - d * DAY - Math.floor(Math.random() * 12 * 3_600_000));
      const pvCount = 1 + Math.floor(Math.random() * 4);
      const src = pick(SOURCES);
      const visitorId = randomBytes(16).toString('hex');
      const paths = Array.from({ length: pvCount }, () => pick(PAGES));
      const lastActivityAt = new Date(startedAt.getTime() + (pvCount - 1) * 45_000);
      const session = await prisma.session.create({
        data: {
          websiteId: website.id,
          visitorId,
          startedAt,
          lastActivityAt,
          entryPage: paths[0]!,
          exitPage: paths[pvCount - 1]!,
          pageviewCount: pvCount,
          eventCount: pvCount,
          referrerHost: src.host,
          sourceType: src.type,
          sourceName: src.name,
          browser: pick(BROWSERS),
          os: pick(OSES),
          device: pick(DEVICES),
        },
      });
      await prisma.trackingEvent.createMany({
        data: paths.map((path, idx) => ({
          websiteId: website.id,
          sessionId: session.id,
          visitorId,
          name: 'pageview',
          path,
          createdAt: new Date(startedAt.getTime() + idx * 45_000),
        })),
      });
      const key = startedAt.toISOString().slice(0, 10);
      const s = stats.get(key) ?? { pageviews: 0, visits: 0, events: 0 };
      s.pageviews += pvCount;
      s.visits += 1;
      s.events += pvCount;
      stats.set(key, s);
    }
  }

  for (const [date, s] of stats) {
    await prisma.dailyStats.create({
      data: { websiteId: website.id, date: new Date(`${date}T00:00:00.000Z`), ...s },
    });
  }
  console.log(`Seeded demo user ${email} / demo12345 and website demo.local (${stats.size} days).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
