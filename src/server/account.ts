import { db } from "@/lib/db";
import { HttpError } from "@/lib/auth";
import { ADMIN_ROLE_KEYS } from "@/lib/permissions";
import { parseJson, parseList } from "@/lib/utils";

/**
 * Everything the platform holds about one person, for "Download my data". Their own records only: never
 * password or 2FA material, session or email tokens, other people's data, or internal reviewer notes about them.
 */
export async function exportAccount(userId: string) {
  const u = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      email: true, emailVerifiedAt: true, accountStatus: true, membershipStatus: true, emailPrefs: true, createdAt: true, lastLoginAt: true, totpEnabledAt: true,
      profile: true,
      oauthAccounts: { select: { provider: true, email: true, createdAt: true } },
      roles: { select: { role: { select: { key: true, name: true } }, division: { select: { name: true } }, createdAt: true } },
      applications: { select: { status: true, fullName: true, branch: true, academicYear: true, collegeEmail: true, interests: true, skills: true, githubUrl: true, xUrl: true, experience: true, motivation: true, answers: true, decidedAt: true, createdAt: true } },
      posts: { select: { slug: true, title: true, excerpt: true, content: true, status: true, publishedAt: true, createdAt: true, updatedAt: true } },
      comments: { select: { postId: true, kind: true, body: true, status: true, createdAt: true } },
      commentVotes: { select: { commentId: true, createdAt: true } },
      resourceSaves: { select: { resource: { select: { title: true, url: true } }, createdAt: true } },
      roadmapSaves: { select: { roadmap: { select: { title: true, slug: true } }, goal: true, targetDate: true, createdAt: true } },
      topicProgress: { select: { topic: { select: { title: true } }, completedAt: true } },
      problemsSuggest: { select: { slug: true, title: true, description: true, approval: true, createdAt: true } },
      problemInterest: { select: { problem: { select: { title: true } }, createdAt: true } },
      problemSaves: { select: { problem: { select: { title: true } }, createdAt: true } },
      submissions: { select: { problem: { select: { title: true } }, repoUrl: true, demoUrl: true, summary: true, status: true, createdAt: true } },
      teamMemberships: { select: { team: { select: { name: true, slug: true } }, role: true, joinedAt: true } },
      teamRequests: { select: { team: { select: { name: true } }, type: true, status: true, message: true, createdAt: true } },
      reports: { select: { targetType: true, targetId: true, reason: true, details: true, status: true, createdAt: true } },
      chapterMemberships: { select: { chapter: { select: { name: true, batch: true } }, role: true, status: true, joinedAt: true, leftAt: true } },
    },
  });
  const registrations = await db.eventRegistration.findMany({
    // Guest registrations made under this address count as theirs only once they proved they own it: an unverified
    // account may be squatting someone else's email.
    where: u.emailVerifiedAt ? { OR: [{ userId }, { email: u.email }] } : { userId },
    select: { event: { select: { title: true, startsAt: true } }, name: true, email: true, answers: true, status: true, code: true, createdAt: true },
  });
  const { profile, applications, emailPrefs, ...account } = u;
  return {
    exportedAt: new Date().toISOString(),
    account: { ...account, twoFactorEnabled: !!u.totpEnabledAt, totpEnabledAt: undefined, emailPrefs: parseJson(emailPrefs, {}) },
    profile: profile && { ...profile, id: undefined, userId: undefined, skills: parseList(profile.skills), interests: parseList(profile.interests) },
    applications: applications.map((a) => ({ ...a, interests: parseList(a.interests), skills: parseList(a.skills), answers: parseJson(a.answers, {}) })),
    eventRegistrations: registrations.map((r) => ({ ...r, answers: parseJson(r.answers, {}) })),
  };
}

/**
 * "Delete my account". Articles, comments, challenges, teams and events stay, credited to "Deleted member", because
 * other people's replies and work hang off them; everything personal is erased and the login is destroyed.
 * The User row stays only as that anonymous author.
 */
export async function deleteAccount(userId: string) {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, emailVerifiedAt: true, profile: { select: { slug: true } }, roles: { select: { role: { select: { key: true } } } } } });
  // Email-matched rows (guest registrations, queued mail) are theirs only if they verified the address.
  const byEmail = !!u.emailVerifiedAt;
  if (u.roles.some((r) => (ADMIN_ROLE_KEYS as readonly string[]).includes(r.role.key))) {
    const others = await db.userRole.count({ where: { userId: { not: userId }, role: { key: { in: [...ADMIN_ROLE_KEYS] } }, user: { accountStatus: "active", emailVerifiedAt: { not: null } } } });
    if (others === 0) throw new HttpError(409, "You are the last administrative officer. Assign the role to someone else before deleting your account.");
  }
  const leads = await db.teamMember.count({ where: { userId, role: "lead", team: { status: { not: "archived" } } } });
  if (leads > 0) throw new HttpError(409, "You lead a team. Hand the lead role to someone else, or archive the team, before deleting your account.");

  const gone = `deleted-${userId}`;
  // Their uploads (avatars, the imported provider photo) go too, except images their retained articles still show.
  const posts = await db.post.findMany({ where: { authorId: userId }, select: { coverUrl: true, content: true } });
  const used = posts.map((p) => `${p.coverUrl ?? ""}\n${p.content}`).join("\n");
  const uploads = await db.mediaAsset.findMany({ where: { uploaderId: userId }, select: { id: true, filename: true } });
  const drop = uploads.filter((a) => !used.includes(`/media/${a.filename}`)).map((a) => a.id);
  await db.$transaction([
    db.mediaAsset.deleteMany({ where: { id: { in: drop } } }),
    db.session.deleteMany({ where: { userId } }),
    db.oAuthAccount.deleteMany({ where: { userId } }),
    db.emailToken.deleteMany({ where: { userId } }),
    db.userRole.deleteMany({ where: { userId } }),
    db.membershipApplication.deleteMany({ where: { userId } }),
    db.eventRegistration.deleteMany({ where: byEmail ? { OR: [{ userId }, { email: u.email }] } : { userId } }),
    db.commentVote.deleteMany({ where: { userId } }),
    db.resourceBookmark.deleteMany({ where: { userId } }),
    db.roadmapSave.deleteMany({ where: { userId } }),
    db.topicProgress.deleteMany({ where: { userId } }),
    db.problemInterest.deleteMany({ where: { userId } }),
    db.problemSave.deleteMany({ where: { userId } }),
    db.teamMember.deleteMany({ where: { userId } }),
    db.teamRequest.deleteMany({ where: { userId } }),
    db.chapterMember.deleteMany({ where: { userId } }),
    ...(byEmail ? [db.emailOutbox.deleteMany({ where: { toEmail: u.email } })] : []),
    // A position linked to this username must not pass to whoever claims the name next.
    ...(u.profile ? [db.leadershipEntry.updateMany({ where: { profileSlug: u.profile.slug }, data: { name: "Vacant", profileSlug: null, photoUrl: null, bio: null, githubUrl: null, xUrl: null, linkedinUrl: null } })] : []),
    db.profile.update({
      where: { userId },
      data: { slug: gone, displayName: "Deleted member", avatarUrl: null, branch: null, academicYear: null, bio: null, skills: "[]", interests: "[]", githubUrl: null, xUrl: null, linkedinUrl: null, contactEmail: null, contactPhone: null, showEmail: false, showPhone: false, isPublic: false, divisionId: null, onboardingAnswers: "{}", onboardedAt: null },
    }),
    db.user.update({
      where: { id: userId },
      data: { email: `${gone}@deleted.invalid`, passwordHash: null, emailVerifiedAt: null, accountStatus: "deleted", membershipStatus: "none", emailPrefs: "{}", lastLoginAt: null, totpSecret: null, totpEnabledAt: null, totpLastStep: null, recoveryCodes: "[]" },
    }),
  ]);
}
