-- Preserve all historical rows; nullable digests explicitly invalidate legacy approvals for new releases.
ALTER TABLE "ContentRevision" ADD COLUMN "baseVersion" TEXT;
ALTER TABLE "ContentSignoff" ADD COLUMN "contentVersion" TEXT;
