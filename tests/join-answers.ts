// Valid answers for the active required join questions, whatever an admin has configured.
// Used by the API tests and the e2e tests so applications keep passing when questions change.
export type QuestionRow = { key: string; type: string; options: string; min: number | null; max: number | null };

export function sampleAnswer(q: QuestionRow): string | string[] {
  const opts: string[] = JSON.parse(q.options || "[]");
  switch (q.type) {
    case "checkbox": return opts.slice(0, Math.max(1, q.min ?? 1));
    case "select": case "radio": return opts[0]!;
    case "number": return String(q.min ?? 1);
    case "email": return "applicant@example.com";
    case "url": return "https://example.com/portfolio";
    case "phone": return "+91 98765 43210";
    case "date": return "2026-01-15";
    default: {
      const text = "I enjoy building machine learning projects and helping classmates learn. ";
      return text.repeat(Math.ceil((q.min ?? 1) / text.length)).slice(0, q.max ?? 2000).trim();
    }
  }
}

export const sampleAnswers = (questions: QuestionRow[]) => Object.fromEntries(questions.map((q) => [q.key, sampleAnswer(q)]));
