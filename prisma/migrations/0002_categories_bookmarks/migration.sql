-- Rename categories in place. Existing excuses keep their closest match.
CREATE TYPE "Category_new" AS ENUM ('LATE_TO_CLASS', 'ASSIGNMENTS', 'EXAMS', 'GROUP_WORK', 'CODING', 'MEETINGS', 'GENERAL');
ALTER TABLE "Excuse" ALTER COLUMN "category" TYPE "Category_new" USING (
  CASE "category"::text
    WHEN 'MISSING_CLASS' THEN 'LATE_TO_CLASS'
    WHEN 'LATE_ARRIVAL' THEN 'LATE_TO_CLASS'
    WHEN 'LATE_ASSIGNMENT' THEN 'ASSIGNMENTS'
    WHEN 'CODING_DISASTER' THEN 'CODING'
    WHEN 'MISSED_MEETING' THEN 'MEETINGS'
    ELSE 'GENERAL'
  END)::"Category_new";
DROP TYPE "Category";
ALTER TYPE "Category_new" RENAME TO "Category";

CREATE TABLE "Bookmark" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "excuseId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Bookmark_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Bookmark_excuseId_idx" ON "Bookmark"("excuseId");
CREATE UNIQUE INDEX "Bookmark_userId_excuseId_key" ON "Bookmark"("userId", "excuseId");
ALTER TABLE "Bookmark" ADD CONSTRAINT "Bookmark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Bookmark" ADD CONSTRAINT "Bookmark_excuseId_fkey" FOREIGN KEY ("excuseId") REFERENCES "Excuse"("id") ON DELETE CASCADE ON UPDATE CASCADE;
