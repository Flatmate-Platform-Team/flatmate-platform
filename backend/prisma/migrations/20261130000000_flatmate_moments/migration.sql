CREATE TYPE "MomentAudience" AS ENUM ('EVERYONE', 'FRIENDS', 'MATCHES', 'HOUSEHOLD');
CREATE TYPE "MomentMediaType" AS ENUM ('PHOTO', 'VIDEO');
CREATE TYPE "FriendshipStatus" AS ENUM ('PENDING', 'ACCEPTED');
CREATE TYPE "HouseholdMemberStatus" AS ENUM ('INVITED', 'ACTIVE');
CREATE TYPE "NotificationType" AS ENUM ('MOMENT_REACTION', 'MOMENT_REPLY', 'FRIEND_REQUEST', 'FRIEND_ACCEPTED', 'HOUSEHOLD_INVITE');
CREATE TYPE "MomentReportStatus" AS ENUM ('OPEN', 'REVIEWED', 'DISMISSED');
ALTER TABLE "Profile" ADD COLUMN "avatarUrl" TEXT;
ALTER TABLE "Profile" ADD COLUMN "momentsPublic" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "Friendship" ("id" TEXT NOT NULL,"requesterId" TEXT NOT NULL,"recipientId" TEXT NOT NULL,"status" "FriendshipStatus" NOT NULL DEFAULT 'PENDING',"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"acceptedAt" TIMESTAMP(3),CONSTRAINT "Friendship_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "Friendship_requesterId_recipientId_key" ON "Friendship"("requesterId","recipientId");
CREATE INDEX "Friendship_recipientId_status_idx" ON "Friendship"("recipientId","status");
CREATE INDEX "Friendship_requesterId_status_idx" ON "Friendship"("requesterId","status");
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Household" ("id" TEXT NOT NULL,"name" TEXT NOT NULL,"creatorId" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "Household_pkey" PRIMARY KEY ("id"));
CREATE INDEX "Household_creatorId_idx" ON "Household"("creatorId");
ALTER TABLE "Household" ADD CONSTRAINT "Household_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "HouseholdMember" ("id" TEXT NOT NULL,"householdId" TEXT NOT NULL,"userId" TEXT NOT NULL,"invitedById" TEXT NOT NULL,"status" "HouseholdMemberStatus" NOT NULL DEFAULT 'INVITED',"invitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"joinedAt" TIMESTAMP(3),CONSTRAINT "HouseholdMember_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "HouseholdMember_householdId_userId_key" ON "HouseholdMember"("householdId","userId");
CREATE INDEX "HouseholdMember_userId_status_idx" ON "HouseholdMember"("userId","status");
ALTER TABLE "HouseholdMember" ADD CONSTRAINT "HouseholdMember_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdMember" ADD CONSTRAINT "HouseholdMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Moment" ("id" TEXT NOT NULL,"ownerId" TEXT NOT NULL,"mediaKey" TEXT NOT NULL,"mediaType" "MomentMediaType" NOT NULL,"contentType" TEXT NOT NULL,"caption" TEXT NOT NULL DEFAULT '',"overlayText" TEXT,"sticker" TEXT NOT NULL DEFAULT '',"filter" TEXT NOT NULL DEFAULT 'natural',"audience" "MomentAudience" NOT NULL,"allowSaving" BOOLEAN NOT NULL DEFAULT false,"locationLabel" TEXT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"expiresAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "Moment_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "Moment_mediaKey_key" ON "Moment"("mediaKey");
CREATE INDEX "Moment_ownerId_expiresAt_idx" ON "Moment"("ownerId","expiresAt");
CREATE INDEX "Moment_audience_expiresAt_createdAt_idx" ON "Moment"("audience","expiresAt","createdAt");
ALTER TABLE "Moment" ADD CONSTRAINT "Moment_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "MomentMemory" ("id" TEXT NOT NULL,"momentId" TEXT NOT NULL,"userId" TEXT NOT NULL,"savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "MomentMemory_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "MomentMemory_momentId_userId_key" ON "MomentMemory"("momentId","userId");
CREATE INDEX "MomentMemory_userId_savedAt_idx" ON "MomentMemory"("userId","savedAt");
ALTER TABLE "MomentMemory" ADD CONSTRAINT "MomentMemory_momentId_fkey" FOREIGN KEY ("momentId") REFERENCES "Moment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MomentMemory" ADD CONSTRAINT "MomentMemory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "MomentView" ("id" TEXT NOT NULL,"momentId" TEXT NOT NULL,"viewerId" TEXT NOT NULL,"viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "MomentView_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "MomentView_momentId_viewerId_key" ON "MomentView"("momentId","viewerId");
CREATE INDEX "MomentView_momentId_viewedAt_idx" ON "MomentView"("momentId","viewedAt");
ALTER TABLE "MomentView" ADD CONSTRAINT "MomentView_momentId_fkey" FOREIGN KEY ("momentId") REFERENCES "Moment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MomentView" ADD CONSTRAINT "MomentView_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "MomentReaction" ("id" TEXT NOT NULL,"momentId" TEXT NOT NULL,"userId" TEXT NOT NULL,"emoji" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "MomentReaction_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "MomentReaction_momentId_userId_key" ON "MomentReaction"("momentId","userId");
CREATE INDEX "MomentReaction_momentId_idx" ON "MomentReaction"("momentId");
ALTER TABLE "MomentReaction" ADD CONSTRAINT "MomentReaction_momentId_fkey" FOREIGN KEY ("momentId") REFERENCES "Moment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MomentReaction" ADD CONSTRAINT "MomentReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "MomentReply" ("id" TEXT NOT NULL,"momentId" TEXT NOT NULL,"senderId" TEXT NOT NULL,"body" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "MomentReply_pkey" PRIMARY KEY ("id"));
CREATE INDEX "MomentReply_momentId_createdAt_idx" ON "MomentReply"("momentId","createdAt");
CREATE INDEX "MomentReply_senderId_createdAt_idx" ON "MomentReply"("senderId","createdAt");
ALTER TABLE "MomentReply" ADD CONSTRAINT "MomentReply_momentId_fkey" FOREIGN KEY ("momentId") REFERENCES "Moment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MomentReply" ADD CONSTRAINT "MomentReply_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "MomentReport" ("id" TEXT NOT NULL,"momentId" TEXT NOT NULL,"reporterId" TEXT NOT NULL,"reason" TEXT NOT NULL,"status" "MomentReportStatus" NOT NULL DEFAULT 'OPEN',"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "MomentReport_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "MomentReport_momentId_reporterId_key" ON "MomentReport"("momentId","reporterId");
CREATE INDEX "MomentReport_status_createdAt_idx" ON "MomentReport"("status","createdAt");
ALTER TABLE "MomentReport" ADD CONSTRAINT "MomentReport_momentId_fkey" FOREIGN KEY ("momentId") REFERENCES "Moment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MomentReport" ADD CONSTRAINT "MomentReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Block" ("id" TEXT NOT NULL,"blockerId" TEXT NOT NULL,"blockedUserId" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "Block_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "Block_blockerId_blockedUserId_key" ON "Block"("blockerId","blockedUserId");
CREATE INDEX "Block_blockedUserId_idx" ON "Block"("blockedUserId");
ALTER TABLE "Block" ADD CONSTRAINT "Block_blockerId_fkey" FOREIGN KEY ("blockerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Block" ADD CONSTRAINT "Block_blockedUserId_fkey" FOREIGN KEY ("blockedUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Notification" ("id" TEXT NOT NULL,"recipientId" TEXT NOT NULL,"actorId" TEXT NOT NULL,"momentId" TEXT,"type" "NotificationType" NOT NULL,"message" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"readAt" TIMESTAMP(3),CONSTRAINT "Notification_pkey" PRIMARY KEY ("id"));
CREATE INDEX "Notification_recipientId_createdAt_idx" ON "Notification"("recipientId","createdAt");
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_momentId_fkey" FOREIGN KEY ("momentId") REFERENCES "Moment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
