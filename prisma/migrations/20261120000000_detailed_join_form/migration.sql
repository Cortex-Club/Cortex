-- A fuller membership application: contact details, role, expertise, what makes the applicant unique, past help and roles, and commitment.
-- Questions can also limit their answers (min/max) and use more answer types.
ALTER TABLE "ApplicationField" ADD COLUMN "min" INTEGER, ADD COLUMN "max" INTEGER;

-- These are ordinary admin-managed join questions: admins can edit, reorder, make optional or switch off any of them in Admin → Settings.
INSERT INTO "ApplicationField" ("id", "key", "label", "help", "type", "options", "required", "active", "sortOrder", "form", "min", "max") VALUES
 ('join_phone', 'phone', 'Phone / WhatsApp number', 'Used only to contact you about auditions.', 'phone', '[]', true, true, 10, 'join', NULL, NULL),
 ('join_roll', 'roll_number', 'College roll / enrollment number', NULL, 'text', '[]', true, true, 11, 'join', 3, 30),
 ('join_linkedin', 'linkedin', 'LinkedIn profile', 'https://linkedin.com/in/you', 'url', '[]', false, true, 12, 'join', NULL, NULL),
 ('join_portfolio', 'portfolio', 'Portfolio, project or resume link', 'A website, Drive link, Kaggle, Behance, deployed project…', 'url', '[]', false, true, 13, 'join', NULL, NULL),

 ('join_role', 'role', 'Which teams do you want to work in?', 'Pick one or two.', 'checkbox',
  '["AI / Machine Learning","Web & App Development","Research","Design & Media","Content & Writing","Events & Management","Outreach & Social Media"]', true, true, 20, 'join', 1, 2),
 ('join_level', 'expertise_level', 'Your overall level', NULL, 'radio',
  '["Beginner: just starting out","Intermediate: built a few projects","Advanced: built and shipped real work"]', true, true, 21, 'join', NULL, NULL),
 ('join_expertise', 'expertise', 'Describe your expertise', 'Tools, languages, frameworks or software you are good at, and how you learned them.', 'textarea', '[]', true, true, 22, 'join', 40, 1500),
 ('join_achievements', 'achievements', 'Achievements and certifications', 'Hackathons, competitions, publications, courses, ranks.', 'textarea', '[]', false, true, 23, 'join', NULL, 1500),

 ('join_unique', 'unique', 'What makes you unique?', 'What would you bring to CORTEX that others might not?', 'textarea', '[]', true, true, 30, 'join', 50, 1000),
 ('join_helped', 'helped_others', 'How have you helped others before?', 'Teaching or mentoring juniors, answering doubts, open-source contributions, organising study groups…', 'textarea', '[]', true, true, 31, 'join', 30, 1000),
 ('join_previous', 'previous_roles', 'Previous clubs, societies, internships or leadership roles', 'Name the place, your role and what you did there. Write "None" if this is your first.', 'textarea', '[]', true, true, 32, 'join', 4, 1500),
 ('join_teamwork', 'teamwork', 'Tell us about a time you worked to a deadline or handled a disagreement in a team', NULL, 'textarea', '[]', false, true, 33, 'join', NULL, 1000),
 ('join_idea', 'idea', 'One event, project or initiative you would like CORTEX to run', NULL, 'textarea', '[]', false, true, 34, 'join', NULL, 800),

 ('join_hours', 'hours_per_week', 'How many hours a week can you give CORTEX?', NULL, 'radio',
  '["Less than 3 hours","3–5 hours","5–8 hours","More than 8 hours"]', true, true, 40, 'join', NULL, NULL),
 ('join_duration', 'commitment_duration', 'How long can you commit?', NULL, 'radio',
  '["One semester","One academic year","Until I graduate"]', true, true, 41, 'join', NULL, NULL),
 ('join_availability', 'availability', 'When are you usually available?', NULL, 'radio',
  '["Weekdays after classes","Weekends","Both weekdays and weekends"]', true, true, 42, 'join', NULL, NULL),
 ('join_offline', 'offline_events', 'Can you attend on-campus meetings and events?', NULL, 'radio',
  '["Yes, regularly","Most of the time","Only sometimes"]', true, true, 43, 'join', NULL, NULL),
 ('join_other', 'other_commitments', 'Other clubs or commitments that could affect your time', 'Other societies, part-time work, coaching, sports…', 'textarea', '[]', false, true, 44, 'join', NULL, 500),
 ('join_agree', 'agreement', 'Do you agree to attend the audition and follow the CORTEX code of conduct if selected?', NULL, 'radio',
  '["Yes, I agree"]', true, true, 50, 'join', NULL, NULL)
ON CONFLICT ("key") DO NOTHING;
