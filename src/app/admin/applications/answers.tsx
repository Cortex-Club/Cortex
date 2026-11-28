import { Fragment } from "react";
import { parseJson, parseList } from "@/lib/utils";

type App = { preferredDivisionId: string | null; interests: string; skills: string; experience: string | null; motivation: string; answers: string };

/** Everything someone filled in on the join form. Shared by Applications and Users & roles. */
export function ApplicationAnswers({ a, division, label }: { a: App; division: Map<string, string>; label: Map<string, string> }) {
  const answers = parseJson<Record<string, string>>(a.answers, {});
  return (
    <dl className="answers-grid">
      <dt>Preferred division</dt><dd>{a.preferredDivisionId ? division.get(a.preferredDivisionId) : "No preference"}</dd>
      {parseList(a.interests).length > 0 && <><dt>Interests</dt><dd>{parseList(a.interests).join(", ")}</dd></>}
      {parseList(a.skills).length > 0 && <><dt>Skills</dt><dd>{parseList(a.skills).join(", ")}</dd></>}
      {a.experience && <><dt>Projects and experience</dt><dd className="pre">{a.experience}</dd></>}
      <dt>Motivation</dt><dd className="pre">{a.motivation}</dd>
      {Object.entries(answers).filter(([, val]) => String(val ?? "").trim()).map(([k, val]) => <Fragment key={k}><dt>{label.get(k) ?? k}</dt><dd className="pre">{Array.isArray(val) ? val.join(", ") : val}</dd></Fragment>)}
    </dl>
  );
}
