import type { ApplicationField } from "@/generated/prisma/client";
import type { FieldDef } from "@/components/ui/auto-form";
import { ACADEMIC_YEARS, BRANCHES, QUESTION_TYPES, skillOptions } from "./constants";
import { parseList } from "./utils";

// The membership application, shared by /join (what applicants fill in) and /admin/join-form (where admins edit and
// preview it), so the two can never drift apart.

// Admin question types → form controls ("checkbox" questions are a group of boxes; "phone" is a tel input).
const QUESTION_FIELD: Record<string, FieldDef["type"]> = { text: "text", textarea: "textarea", number: "number", email: "email", url: "url", phone: "tel", date: "date", select: "select", radio: "radio", checkbox: "checkboxes" };

// The application in four steps. Admin questions (answers.<key>, from the detailed_join_form migration) are placed
// by key; any question an admin adds later goes on the last step.
export const JOIN_STEPS = [
  { title: "About you", fields: ["fullName", "branch", "academicYear", "collegeEmail", "answers.phone", "answers.roll_number"] },
  { title: "Skills", fields: ["preferredDivisionId", "interests", "skills", "answers.role", "answers.expertise_level", "answers.expertise", "answers.achievements"] },
  { title: "Experience", fields: ["githubUrl", "xUrl", "answers.linkedin", "answers.portfolio", "experience", "answers.previous_roles", "answers.helped_others", "answers.teamwork", "answers.unique"] },
  { title: "Commitment", fields: ["motivation", "answers.idea", "answers.hours_per_week", "answers.commitment_duration", "answers.availability", "answers.offline_events", "answers.other_commitments", "answers.agreement"] },
];

/** The step a field is shown on, the way AutoForm places it: listed fields by name, anything else on the last step. */
export const joinStepOf = (name: string) => { const i = JOIN_STEPS.findIndex((s) => s.fields.includes(name)); return i < 0 ? JOIN_STEPS.length - 1 : i; };

/** An admin question as a form field. */
export const questionField = (f: ApplicationField): FieldDef => ({ name: `answers.${f.key}`, label: f.label, help: f.help ?? undefined, required: f.required, type: QUESTION_FIELD[f.type] ?? "text", full: f.type === "textarea" || f.type === "radio" || f.type === "checkbox", min: f.min, max: f.max, options: parseList(f.options).map((o) => ({ value: o, label: o })) });

/** Every field of the application, in order: the fixed ones, then the admin's active questions. */
export function joinFields(divisions: { id: string; name: string }[], questions: ApplicationField[]): FieldDef[] {
  return [
    { name: "fullName", label: "Full name", required: true },
    { name: "branch", label: "Branch", type: "select", options: BRANCHES.map((b) => ({ value: b, label: b })), required: true },
    { name: "academicYear", label: "Academic year", type: "select", options: ACADEMIC_YEARS.map((b) => ({ value: b, label: b })), required: true },
    { name: "collegeEmail", label: "College email (if you have one)", type: "email" },
    { name: "preferredDivisionId", label: "Preferred division", type: "select", options: divisions.map((d) => ({ value: d.id, label: d.name })), placeholder: "No preference" },
    { name: "interests", label: "Technical interests", type: "list", required: true, placeholder: "e.g. NLP, computer vision" },
    { name: "skills", label: "Skills", type: "tags", options: skillOptions(), creatable: true, max: 30, placeholder: "Pick or type a skill" },
    { name: "githubUrl", label: "GitHub profile", type: "url", placeholder: "https://github.com/you" },
    { name: "xUrl", label: "X profile", type: "url", placeholder: "https://x.com/you" },
    { name: "experience", label: "Projects you have built", type: "textarea", rows: 4, full: true, help: "For each: the problem, your role, the tools you used and the result." },
    { name: "motivation", label: "Why do you want to join CORTEX?", type: "textarea", rows: 5, required: true, full: true, help: "At least 30 characters." },
    ...questions.map(questionField),
  ];
}

/** The settings of one admin question, for the editors on /admin/join-form and /admin/settings (welcome questions). */
export const QUESTION_EDIT_FIELDS: FieldDef[] = [
  { name: "label", label: "Question", required: true },
  { name: "help", label: "Help text" },
  { name: "type", label: "Answer type", type: "select", options: Object.entries(QUESTION_TYPES).map(([value, label]) => ({ value, label })), required: true },
  { name: "options", label: "Options (dropdown, radio buttons, checkboxes)", type: "list", help: "Comma-separated." },
  { name: "min", label: "Minimum", type: "number", help: "Characters for text, the lowest value for numbers, boxes to tick for checkboxes. Empty = no limit." },
  { name: "max", label: "Maximum", type: "number", help: "Same units as the minimum. Empty = no limit (text stops at 2000 characters)." },
  { name: "sortOrder", label: "Order", type: "number" },
  { name: "required", label: "Required", type: "checkbox" },
  { name: "active", label: "Shown on the form", type: "checkbox" },
];
