// Single source of truth for permissions and the default role → permission map.
// Roles/permissions live in the database (seeded from here), so new ones can be added without code changes
// to the enforcement layer: code only ever asks "can this viewer do <permission>?".

export const PERMISSIONS = {
  // account / profile
  "profile.edit_own": "Edit own profile and settings",
  "directory.view": "View the member directory",
  // discussions
  "discussion.participate": "Ask, answer, reply and vote on blog discussions",
  "report.create": "Report content",
  "library.save": "Save resources, roadmaps and challenges; track learning progress",
  // member features
  "blog.create": "Write and publish blog posts",
  "problem.suggest": "Suggest Problem Lab challenges",
  "problem.participate": "Express interest, submit work for challenges",
  "team.create": "Create teams",
  "team.collaborate": "Join teams and collaborate",
  "member.contact_view": "View contact details members chose to share",
  // division scoped
  "roadmap.manage_division": "Manage roadmaps belonging to own division",
  // admin
  "user.manage": "View users, suspend/restore accounts",
  "role.assign": "Assign and revoke roles; appoint division leads",
  "membership.review": "Review membership applications",
  "blog.moderate": "Moderate and remove any blog post",
  "discussion.moderate": "Moderate comments and resolve reports",
  "taxonomy.manage": "Manage categories and tags",
  "resource.curate": "Curate Research Radar resources",
  "roadmap.manage": "Manage all roadmaps",
  "problem.approve": "Approve problems and review submissions",
  "team.moderate": "Moderate teams and project records",
  "site.manage": "Manage announcements, divisions, team page, homepage and media",
  "audit.view": "View audit logs",
  "settings.manage": "Configure platform settings",
} as const;

export type Permission = keyof typeof PERMISSIONS;

const REGISTERED: Permission[] = ["profile.edit_own", "directory.view", "discussion.participate", "report.create", "library.save"];
const MEMBER: Permission[] = [
  ...REGISTERED,
  "blog.create",
  "problem.suggest",
  "problem.participate",
  "team.create",
  "team.collaborate",
  "member.contact_view",
];
const LEAD: Permission[] = [...MEMBER, "roadmap.manage_division"];

export const DEFAULT_ROLES: { key: string; name: string; description: string; permissions: Permission[] }[] = [
  { key: "user", name: "Registered user", description: "Verified account holder", permissions: REGISTERED },
  { key: "member", name: "CORTEX member", description: "Approved society member", permissions: MEMBER },
  { key: "division_lead", name: "Division lead", description: "Leads one division", permissions: LEAD },
  { key: "admin", name: "Administrator", description: "Full platform control", permissions: Object.keys(PERMISSIONS) as Permission[] },
];

export const ROLE_KEYS = { user: "user", member: "member", lead: "division_lead", admin: "admin" } as const;
