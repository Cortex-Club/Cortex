// Single source of truth for permissions and the default role → permission map.
// Roles/permissions live in the database (seeded from here), so new ones can be added without code changes
// to the enforcement layer: code only ever asks "can this viewer do <permission>?".

export const PERMISSIONS = {
  // account / profile
  "profile.edit_own": "Edit own profile and settings",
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
  "event.manage": "Create, edit, publish and archive CORTEX events",
  "event.registrations.view": "View event registration lists and waitlists",
  "event.registrations.manage": "Cancel registrations and manage event waitlists",
} as const;

export type Permission = keyof typeof PERMISSIONS;

// The member directory is public by design (public profiles only; contact details are gated in serializeProfile),
// so there is deliberately no "directory.view" permission that would suggest otherwise.
const REGISTERED: Permission[] = ["profile.edit_own", "discussion.participate", "report.create", "library.save"];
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
/** Every permission beyond a division lead's: holding any of these gives access to the admin console. */
export const STAFF_PERMISSIONS = (Object.keys(PERMISSIONS) as Permission[]).filter((p) => !LEAD.includes(p));
const ADMIN: Permission[] = Object.keys(PERMISSIONS) as Permission[];

export const DEFAULT_ROLES: { key: string; name: string; description: string; permissions: Permission[] }[] = [
  { key: "user", name: "Learner", description: "Registered learner who can read, discuss and track learning", permissions: REGISTERED },
  { key: "member", name: "Community member", description: "Official CORTEX community member", permissions: MEMBER },
  { key: "division_lead", name: "Division lead", description: "Leads one division", permissions: LEAD },
  { key: "cortex_team_lead", name: "Community member — Team Lead", description: "Official member who leads one division and its learning activity", permissions: LEAD },
  { key: "associate", name: "Community member — Associate", description: "Official associate in the CORTEX community", permissions: MEMBER },
  { key: "treasurer", name: "Treasurer", description: "Can view attendee records and manage event registration status", permissions: ["event.registrations.view", "event.registrations.manage"] },
  { key: "president", name: "President", description: "Society president with platform administration access", permissions: ADMIN },
  { key: "vice_president", name: "Vice President", description: "Society vice president with platform administration access", permissions: ADMIN },
  { key: "faculty_coordinator", name: "Faculty Coordinator", description: "Faculty coordinator with platform administration access", permissions: ADMIN },
  { key: "admin", name: "Administrator", description: "Full platform control", permissions: ADMIN },
];

/**
 * Roles that start with these permissions but that admins may edit, like the roles they create themselves
 * (Admin → Settings → Roles). Created once (seed and migration); never overwritten afterwards.
 */
export const EDITABLE_DEFAULT_ROLES: { key: string; name: string; description: string; permissions: Permission[] }[] = [
  { key: "junior_president", name: "Junior President", description: "Society junior president", permissions: MEMBER },
  { key: "junior_vice_president", name: "Junior Vice President", description: "Society junior vice president", permissions: MEMBER },
];
/** Keys of roles admins create in Admin → Settings start with this, so they never collide with built-in roles. */
export const CUSTOM_ROLE_PREFIX = "custom_";

export const ADMIN_ROLE_KEYS = ["admin", "president", "vice_president", "faculty_coordinator"] as const;
export const DIVISION_LEAD_ROLE_KEYS = ["division_lead", "cortex_team_lead"] as const;
export const MANAGEABLE_ROLE_KEYS = [...ADMIN_ROLE_KEYS, ...DIVISION_LEAD_ROLE_KEYS, "treasurer"] as const;
export const ROLE_KEYS = { user: "user", member: "member", associate: "associate", lead: "division_lead", admin: "admin" } as const;
