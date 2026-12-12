CREATE TABLE IF NOT EXISTS "CommunityComment" (
  "id" TEXT NOT NULL,
  "displayName" VARCHAR(40) NOT NULL,
  "country" VARCHAR(60),
  "body" VARCHAR(600) NOT NULL,
  "visitorId" VARCHAR(64) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommunityComment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CommunityComment_createdAt_idx" ON "CommunityComment" ("createdAt");
CREATE INDEX IF NOT EXISTS "CommunityComment_visitorId_createdAt_idx" ON "CommunityComment" ("visitorId", "createdAt");
CREATE TABLE IF NOT EXISTS "CommunityLike" (
  "id" TEXT NOT NULL,
  "postKey" VARCHAR(80) NOT NULL DEFAULT 'global-wall',
  "visitorId" VARCHAR(64) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommunityLike_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommunityLike_postKey_visitorId_key" UNIQUE ("postKey", "visitorId")
);
CREATE INDEX IF NOT EXISTS "CommunityLike_postKey_idx" ON "CommunityLike" ("postKey");
