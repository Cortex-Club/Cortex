export const SITE = {
  name: "CORTEX",
  descriptor: "AI-Focused Society",
  tagline: "BEYOND THE OBVIOUS.",
  institution: "Dronacharya College of Engineering, Gurugram University",
} as const;

export const MEMBERSHIP = ["none", "pending", "approved", "rejected"] as const;
export const ACCOUNT_STATUS = ["active", "suspended"] as const;
export const DIFFICULTY = ["beginner", "intermediate", "advanced"] as const;
export const POST_STATUS = ["draft", "published", "removed"] as const;
export const TEAM_STATUS = ["recruiting", "active", "completed", "archived"] as const;
export const PROBLEM_STAGES = ["open", "interested", "in_progress", "submitted", "completed"] as const;
export const RESOURCE_KINDS = ["reading", "video", "docs", "paper", "practice", "project"] as const;
export const BRANCHES = ["CSE", "CSE (AI & ML)", "CSE (Data Science)", "IT", "ECE", "EE", "ME", "Civil", "Other"] as const;
export const ACADEMIC_YEARS = ["1st year", "2nd year", "3rd year", "4th year", "Alumni", "Other"] as const;
export const PROFILE_INTERESTS = ["DSA", "AI", "Backend", "System Design", "Building in Public"] as const;

export type Difficulty = (typeof DIFFICULTY)[number];

export const STAGE_LABEL: Record<string, string> = {
  open: "Open",
  interested: "Interested",
  in_progress: "In progress",
  submitted: "Submitted",
  completed: "Completed",
};

export const DEFAULT_EMAIL_PREFS = { discussions: true, teams: true, announcements: true, moderation: true };
export type EmailPrefs = typeof DEFAULT_EMAIL_PREFS;

/** Copy that is still a stand-in ("Placeholder — …", "Name to be announced"): public pages leave it out rather than show it. */
export const isPlaceholder = (s?: string | null) => !s?.trim() || /^placeholder\b|\bto be announced\.?$/i.test(s.trim());

// Content shown until the society supplies official copy. All of it is editable from the admin dashboard.
export const DEFAULT_ABOUT = {
  heading: "About CORTEX",
  mission: "Placeholder — the society's official mission statement will be published here.",
  vision: "Placeholder — the society's official vision will be published here.",
  philosophy: "Placeholder — the society's guiding philosophy will be published here.",
  purpose: "Students from every branch at Dronacharya College of Engineering, learning AI and building real projects together.",
  activities: [
    "Technical articles and discussions",
    "Curated research reading",
    "Structured learning roadmaps",
    "Problem-solving challenges and team projects",
  ],
};

export const DEFAULT_HERO = {
  kicker: "AI-Focused Society",
  title: "Beyond the",
  highlight: "Obvious.",
  intro: "Students from every branch at Dronacharya College of Engineering, learning AI and building real projects together.",
  ctaLabel: "Explore the society",
  tags: ["AI", "ML", "Data", "Systems", "Research"],
  // Added to the automatic count of approved members (e.g. team members without an account; negative to leave some out).
  membersExtra: 0,
};

export const DEFAULT_DIVISION_SECTION = {
  title: "Our divisions",
  blurb: "Members collaborate across divisions. Teams are never limited to one division.",
};

export const DEFAULT_CONTACT = {
  email: "",
  location: "Dronacharya College of Engineering · Gurugram University",
  instagram: "https://www.instagram.com/thecortex.dce/",
  linkedin: "https://www.linkedin.com/company/the-cortexdce/",
  github: "https://github.com/Cortex-Club",
  x: "",
};

export const DEFAULT_JOIN = {
  heading: "Become a member",
  intro: "CORTEX is a college-wide community for students interested in AI, software, data and technology. Students from every branch are welcome to learn; Community membership is a separate selective pathway with auditions. Prior technical experience is not required.",
  applicationsOpen: false,
  benefits: [
    "Write and publish approved technical articles",
    "Propose challenges for the Problem Lab",
    "Form project teams across different interests and divisions",
    "Collaborate with other CORTEX Community members",
  ],
  requirements: ["Students from every branch at Dronacharya College of Engineering are welcome to apply when a selection window opens. Interest and commitment matter; prior technical experience is not required."],
  process: [
    "Create an account and verify your email",
    "Complete your profile",
    "Apply when a round opens: after each session, or whenever a seat falls vacant",
    "Take part in the audition round",
    "CORTEX will contact you with the selection outcome",
  ],
};

export const ROLE_LABEL: Record<string, string> = { member: "Community member", associate: "Associate", cortex_team_lead: "Team Lead", division_lead: "Division Lead", treasurer: "Treasurer", president: "President", vice_president: "Vice President", faculty_coordinator: "Faculty Coordinator", junior_president: "Junior President", junior_vice_president: "Junior Vice President", admin: "Administrator", event_registrations: "Event registrations", user: "Learner" };
/** A role key as people read it; roles admins create ("custom_event_head") fall back to their key as words. */
export const roleLabel = (key: string) => ROLE_LABEL[key] ?? key.replace(/^custom_/, "").split("_").filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join(" ");
/** Access levels shown as a public tag (with their division). Every title is public too; access like "admin" never is. */
export const PUBLIC_TITLE_ROLES = ["cortex_team_lead", "division_lead"] as const;

/** Answer types an admin can pick for a join or welcome question. min/max mean characters for text,
 * the value for numbers and how many boxes may be ticked for checkboxes. */
export const QUESTION_TYPES = {
  text: "Short text",
  textarea: "Paragraph",
  number: "Number",
  email: "Email",
  url: "Link (URL)",
  phone: "Phone number",
  date: "Date",
  select: "Dropdown (pick one)",
  radio: "Radio buttons (pick one)",
  checkbox: "Checkboxes (pick several)",
} as const;
export type QuestionType = keyof typeof QUESTION_TYPES;
export const CHOICE_TYPES: readonly string[] = ["select", "radio", "checkbox"];

/** Offered in skill pickers; anything else can still be typed. Kept short and common so the list stays useful. */
export const SKILL_SUGGESTIONS = [
  "Python", "C++", "Java", "JavaScript", "TypeScript", "Go", "Rust", "SQL", "R",
  "Machine Learning", "Deep Learning", "NLP", "Computer Vision", "Reinforcement Learning", "Generative AI", "LLMs", "MLOps",
  "PyTorch", "TensorFlow", "scikit-learn", "Pandas", "NumPy", "Hugging Face", "LangChain", "OpenCV",
  "Data Analysis", "Data Visualization", "Statistics", "DSA", "System Design",
  "React", "Next.js", "Node.js", "Django", "Flask", "FastAPI", "HTML & CSS", "Tailwind CSS",
  "Git", "Linux", "Docker", "Kubernetes", "AWS", "Google Cloud", "Firebase", "PostgreSQL", "MongoDB",
  "UI/UX Design", "Figma", "Public Speaking", "Technical Writing", "Research", "Competitive Programming",
] as const;
export const skillOptions = (extra: readonly string[] = []) =>
  [...new Map([...SKILL_SUGGESTIONS, ...extra].map((s) => [s.toLowerCase(), s])).values()].map((s) => ({ value: s, label: s }));
