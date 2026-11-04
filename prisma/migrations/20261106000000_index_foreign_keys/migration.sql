-- CreateIndex
CREATE INDEX "Comment_authorId_idx" ON "Comment"("authorId");

-- CreateIndex
CREATE INDEX "Comment_parentId_idx" ON "Comment"("parentId");

-- CreateIndex
CREATE INDEX "CommentVote_userId_idx" ON "CommentVote"("userId");

-- CreateIndex
CREATE INDEX "EmailToken_userId_idx" ON "EmailToken"("userId");

-- CreateIndex
CREATE INDEX "Event_createdById_idx" ON "Event"("createdById");

-- CreateIndex
CREATE INDEX "LeadershipEntry_divisionId_idx" ON "LeadershipEntry"("divisionId");

-- CreateIndex
CREATE INDEX "Post_authorId_idx" ON "Post"("authorId");

-- CreateIndex
CREATE INDEX "Post_categoryId_idx" ON "Post"("categoryId");

-- CreateIndex
CREATE INDEX "PostRevision_postId_idx" ON "PostRevision"("postId");

-- CreateIndex
CREATE INDEX "PostTag_tagId_idx" ON "PostTag"("tagId");

-- CreateIndex
CREATE INDEX "Problem_suggestedById_idx" ON "Problem"("suggestedById");

-- CreateIndex
CREATE INDEX "ProblemInterest_userId_idx" ON "ProblemInterest"("userId");

-- CreateIndex
CREATE INDEX "ProblemSave_userId_idx" ON "ProblemSave"("userId");

-- CreateIndex
CREATE INDEX "ProblemSubmission_problemId_idx" ON "ProblemSubmission"("problemId");

-- CreateIndex
CREATE INDEX "ProblemSubmission_teamId_idx" ON "ProblemSubmission"("teamId");

-- CreateIndex
CREATE INDEX "ProblemSubmission_userId_idx" ON "ProblemSubmission"("userId");

-- CreateIndex
CREATE INDEX "Profile_divisionId_idx" ON "Profile"("divisionId");

-- CreateIndex
CREATE INDEX "ResourceBookmark_resourceId_idx" ON "ResourceBookmark"("resourceId");

-- CreateIndex
CREATE INDEX "Roadmap_divisionId_idx" ON "Roadmap"("divisionId");

-- CreateIndex
CREATE INDEX "RoadmapSave_roadmapId_idx" ON "RoadmapSave"("roadmapId");

-- CreateIndex
CREATE INDEX "RoadmapStage_roadmapId_idx" ON "RoadmapStage"("roadmapId");

-- CreateIndex
CREATE INDEX "RoadmapTopic_stageId_idx" ON "RoadmapTopic"("stageId");

-- CreateIndex
CREATE INDEX "RolePermission_permissionId_idx" ON "RolePermission"("permissionId");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Team_creatorId_idx" ON "Team"("creatorId");

-- CreateIndex
CREATE INDEX "Team_problemId_idx" ON "Team"("problemId");

-- CreateIndex
CREATE INDEX "TeamMember_userId_idx" ON "TeamMember"("userId");

-- CreateIndex
CREATE INDEX "TopicProgress_topicId_idx" ON "TopicProgress"("topicId");

-- CreateIndex
CREATE INDEX "TopicResource_topicId_idx" ON "TopicResource"("topicId");

-- CreateIndex
CREATE INDEX "UserRole_divisionId_idx" ON "UserRole"("divisionId");

-- CreateIndex
CREATE INDEX "UserRole_roleId_idx" ON "UserRole"("roleId");

