const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");

const globalForPrisma = globalThis;
const prisma = globalForPrisma.elisyCommunityPrisma || new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.COMMUNITY_DATABASE_URL }),
});
if (process.env.NODE_ENV !== "production") globalForPrisma.elisyCommunityPrisma = prisma;

const POST_KEY = "global-wall";
const OFFICIAL_MOTIVATION = [
  ["motivation-discipline", "DISCIPLINE", "Stay consistent. Your future is built one day at a time."],
  ["motivation-dream-big", "DREAM BIG", "Learn today, build tomorrow, explore the world."],
  ["motivation-keep-going", "KEEP GOING", "Small steps can lead to big achievements."],
  ["motivation-trader-mindset", "TRADER MINDSET", "Patience and risk management matter."],
  ["motivation-global-vision", "GLOBAL VISION", "Your goals can take you beyond borders."],
  ["motivation-stay-focused", "STAY FOCUSED", "Progress comes from daily action."],
  ["motivation-keep-learning", "KEEP LEARNING", "Every chart is another chance to learn."],
  ["motivation-build-your-future", "BUILD YOUR FUTURE", "Skills first. Consistency always."],
];
async function ensureOfficialMotivation() {
  await prisma.communityComment.createMany({
    data: OFFICIAL_MOTIVATION.map(([id, title, body], index) => ({
      id,
      displayName: "ELISY HUB",
      country: "Worldwide",
      body: title + " — " + body,
      visitorId: "elisy-hub-official",
      createdAt: new Date(Date.now() - (OFFICIAL_MOTIVATION.length - index) * 1000),
    })),
    skipDuplicates: true,
  });
}
const validVisitor = (value) => typeof value === "string" && /^[a-zA-Z0-9-]{8,64}$/.test(value);
const clean = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";
const LIKES_BASELINE = 123000;
const COMMENTS_BASELINE = 43000;

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");

  try {
    if (req.method === "GET") {
      await ensureOfficialMotivation();
      const visitorId = clean(req.query?.visitorId, 64);
      const [likes, commentCount, comments, motivation, liked] = await Promise.all([
        prisma.communityLike.count({ where: { postKey: POST_KEY } }),
        prisma.communityComment.count({ where: { visitorId: { not: "elisy-hub-official" } } }),
        prisma.communityComment.findMany({
          where: { visitorId: { not: "elisy-hub-official" } },
          orderBy: { createdAt: "desc" },
          take: 50,
          select: { id: true, displayName: true, country: true, body: true, createdAt: true },
        }),
        prisma.communityComment.findMany({
          where: { visitorId: "elisy-hub-official" },
          orderBy: { createdAt: "asc" },
          select: { id: true, displayName: true, country: true, body: true, createdAt: true },
        }),
        validVisitor(visitorId)
          ? prisma.communityLike.findUnique({ where: { postKey_visitorId: { postKey: POST_KEY, visitorId } } })
          : Promise.resolve(null),
      ]);
      return res.status(200).json({
        likes: LIKES_BASELINE + likes,
        commentCount: COMMENTS_BASELINE + commentCount,
        liked: !!liked,
        comments,
        motivation,
      });
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "Method not allowed" });
    }

    const payload = typeof req.body === "object" && req.body ? req.body : {};
    const visitorId = clean(payload.visitorId, 64);
    if (!validVisitor(visitorId)) return res.status(400).json({ error: "Please refresh the page and try again." });

    if (payload.action === "like") {
      const where = { postKey_visitorId: { postKey: POST_KEY, visitorId } };
      const existing = await prisma.communityLike.findUnique({ where });
      if (existing) {
        await prisma.communityLike.delete({ where: { id: existing.id } });
      } else {
        try {
          await prisma.communityLike.create({ data: { postKey: POST_KEY, visitorId } });
        } catch (error) {
          if (error.code !== "P2002") throw error;
        }
      }
      const [likes, liked] = await Promise.all([
        prisma.communityLike.count({ where: { postKey: POST_KEY } }),
        prisma.communityLike.findUnique({ where }),
      ]);
      return res.status(200).json({ likes: LIKES_BASELINE + likes, liked: !!liked });
    }

    if (payload.action === "comment") {
      const displayName = clean(payload.displayName, 40);
      const country = clean(payload.country, 60) || null;
      const body = clean(payload.body, 600);
      if (!displayName || body.length < 3) return res.status(400).json({ error: "Add your display name and a comment of at least 3 characters." });

      const since = new Date(Date.now() - 30_000);
      const recent = await prisma.communityComment.count({ where: { visitorId, createdAt: { gte: since } } });
      if (recent >= 1) return res.status(429).json({ error: "Please wait 30 seconds before posting another comment." });

      const comment = await prisma.communityComment.create({
        data: { displayName, country, body, visitorId },
        select: { id: true, displayName: true, country: true, body: true, createdAt: true },
      });
      return res.status(201).json({ comment });
    }

    return res.status(400).json({ error: "Unknown community action." });
  } catch (error) {
    console.error("ELISY community API error:", error);
    return res.status(500).json({ error: "The community service is temporarily unavailable. Please try again." });
  }
};
