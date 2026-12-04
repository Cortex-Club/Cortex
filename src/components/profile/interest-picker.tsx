"use client";

import { useState, type FormEvent } from "react";
import { PROFILE_INTERESTS } from "@/lib/constants";
import { ApiError, api } from "@/lib/api-client";

export function InterestPicker({ initialInterests }: { initialInterests: string[] }) {
  const [selected, setSelected] = useState(() => [...new Set(initialInterests)]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const legacyInterests = [...new Set(initialInterests)].filter((interest) => !PROFILE_INTERESTS.includes(interest as (typeof PROFILE_INTERESTS)[number]));

  function toggle(interest: string) {
    setSelected((current) => current.includes(interest) ? current.filter((item) => item !== interest) : [...current, interest]);
    setMessage("");
    setErrors((current) => { const next = { ...current }; delete next.interests; return next; });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setErrors({});
    try {
      await api("/api/me/profile", { method: "PATCH", body: { interests: selected } });
      setMessage("Interests saved.");
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields ?? {});
      setMessage(error instanceof ApiError ? error.message : "Could not save interests. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="interest-picker" onSubmit={save}>
      <p className="small muted">Choose any that fit. These interests appear on your public profile and help people find others working on similar topics.</p>
      <fieldset className="interest-options" disabled={saving} aria-invalid={!!errors.interests} aria-describedby={errors.interests ? "interests-error" : undefined}>
        <legend className="sr-only">Technical interests</legend>
        {PROFILE_INTERESTS.map((interest) => {
          const active = selected.includes(interest);
          return (
            <button key={interest} type="button" className={`interest-option${active ? " is-selected" : ""}`} aria-pressed={active} onClick={() => toggle(interest)}>
              <span className="interest-check" aria-hidden="true">{active ? "✓" : "+"}</span>{interest}
            </button>
          );
        })}
      </fieldset>
      {errors.interests && <span id="interests-error" className="err" role="status">{errors.interests}</span>}
      {legacyInterests.length > 0 && (
        <div className="interest-legacy">
          <span className="small muted">Previously saved interests</span>
          <div className="chips">
            {legacyInterests.map((interest) => {
              const active = selected.includes(interest);
              return <button key={interest} type="button" className={`chip${active ? " on" : ""}`} aria-pressed={active} disabled={saving} onClick={() => toggle(interest)}>{active ? "✓ " : "+ "}{interest}</button>;
            })}
          </div>
        </div>
      )}
      <div className="row interest-picker-actions">
        <button className="btn primary sm" type="submit" disabled={saving}>{saving ? "Saving…" : "Save interests"}</button>
        <span className="small muted" role="status" aria-live="polite">{message}</span>
      </div>
    </form>
  );
}
