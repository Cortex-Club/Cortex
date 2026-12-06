"use client";

import { Fragment, useEffect, useRef, useSyncExternalStore, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { FilePicker } from "@/components/ui/file-picker";
import { Combobox, type ComboCreate, type ComboOption } from "@/components/ui/combobox";
import { AccountsField } from "@/components/ui/user-suggest";

export type FieldDef = {
  name: string; // dotted names build nested objects: "answers.heard_about"
  label: string;
  type?: "text" | "email" | "password" | "textarea" | "select" | "radio" | "checkboxes" | "number" | "tel" | "checkbox" | "list" | "date" | "datetime-local" | "url" | "image" | "images" | "combo" | "tags" | "accounts"; // accounts: emails picked by searching name, email or @username (admins only)
  options?: ComboOption[]; // select, radio, checkboxes; combo and tags also show sub-lines and photos
  help?: string;
  placeholder?: string;
  required?: boolean;
  rows?: number;
  full?: boolean;
  autoComplete?: string;
  timezoneField?: string;
  min?: number | null; // characters for text, the value for numbers, ticked boxes for checkboxes
  max?: number | null;
  section?: string; // starts a titled group of fields (long admin forms)
  none?: string; // combo: an explicit empty choice with this label
  creatable?: boolean; // combo, tags: the typed text can be used when nothing in the list matches
  create?: ComboCreate; // combo: "Add new" creates the item on the server first (a division, a title…)
};

type Values = Record<string, unknown>;

function setDeep(obj: Values, path: string, value: unknown) {
  const keys = path.split(".");
  let cur = obj;
  keys.slice(0, -1).forEach((k) => (cur = (cur[k] ??= {}) as Values));
  cur[keys[keys.length - 1]] = value;
}
function getDeep(obj: Values, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Values)[k] : undefined), obj);
}

function datetimeForZone(value: string, timeZone?: string): string {
  if (!timeZone) return new Date(value).toISOString();
  try {
    const guess = Date.parse(`${value}:00Z`);
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
    const represented = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
    return new Date(guess - (represented - guess)).toISOString();
  } catch { return new Date(value).toISOString(); }
}

function datetimeInputValue(raw: unknown, timeZone?: string): string {
  if (!raw) return "";
  const date = new Date(raw as string);
  if (!timeZone) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).map((part) => [part.type, part.value]));
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  } catch { return datetimeInputValue(raw); }
}

function toPayload(fields: FieldDef[], values: Values, extra?: Values): Values {
  const out: Values = { ...extra };
  for (const f of fields) {
    const raw = getDeep(values, f.name);
    let v: unknown;
    switch (f.type) {
      case "checkbox": v = !!raw; break;
      case "number": v = raw === "" || raw === undefined || raw === null ? undefined : Number(raw); break;
      case "datetime-local": v = raw ? datetimeForZone(String(raw), f.timezoneField ? String(getDeep(values, f.timezoneField) ?? "") : undefined) : null; break;
      case "list": v = String(raw ?? "").split(/[\n,]/).map((s) => s.trim()).filter(Boolean); break;
      case "select": case "radio": v = raw === "" || raw === undefined ? null : raw; break;
      case "checkboxes": v = Array.isArray(raw) ? raw : []; break;
      case "image": v = raw ? raw : null; break;
      case "images": case "tags": case "accounts": v = Array.isArray(raw) ? raw : []; break;
      case "combo": v = raw === "" || raw === undefined ? (f.required ? "" : null) : raw; break; // a required one lets the server say what is missing
      default: v = raw ?? "";
    }
    setDeep(out, f.name, v);
  }
  return out;
}

export function initialValues(fields: FieldDef[], data: Values = {}): Values {
  const v: Values = {};
  for (const f of fields) {
    const raw = getDeep(data, f.name);
    if (f.type === "list") setDeep(v, f.name, Array.isArray(raw) ? raw.join(", ") : "");
    else if (f.type === "checkbox") setDeep(v, f.name, !!raw);
    else if (f.type === "checkboxes" || f.type === "images" || f.type === "tags" || f.type === "accounts") setDeep(v, f.name, Array.isArray(raw) ? raw : []);
    else if (f.type === "date") setDeep(v, f.name, raw ? new Date(raw as string).toISOString().slice(0, 10) : "");
    else if (f.type === "datetime-local") setDeep(v, f.name, datetimeInputValue(raw, f.timezoneField ? String(getDeep(data, f.timezoneField) ?? "") : undefined));
    else setDeep(v, f.name, raw ?? "");
  }
  return v;
}

type Props = {
  fields: FieldDef[];
  url: string;
  method?: "POST" | "PUT" | "PATCH";
  initial?: Values;
  extra?: Values; // constant payload fields (e.g. a token from the URL)
  submitLabel?: string;
  successMessage?: string;
  redirect?: string; // navigate here on success (supports {id}/{slug} from the response)
  refresh?: boolean; // router.refresh() on success (default true when no redirect)
  reset?: boolean; // clear the form after success
  hard?: boolean; // full page load on redirect (use after sign-in so the header re-renders)
  columns?: boolean;
  sticky?: boolean; // keep the Save button in view at the bottom of long forms
  footer?: ReactNode;
  secondary?: ReactNode;
  // A multi-step form: a numbered timeline on top, one step's fields at a time, Submit only on the last step.
  // Fields not listed in any step go on the last one.
  steps?: { title: string; fields: string[] }[];
  onValues?: (values: Values) => void; // every change, e.g. to draw a live preview beside the form
  onSaved?: () => void; // after a successful save, e.g. to clear state kept outside the form
  preview?: boolean; // admin preview: checks the answers like the real form, then sends nothing
  draft?: string; // keep the answers in this browser under this key until a successful submit (survives a reload)
};

const noop = () => () => {};
/** False in the server HTML, true once React runs. Until then the form must not submit natively: a native GET
 * would put every field (passwords included) in the URL, history and server logs. */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

/** What the submit button says after success: "Submit application" → "Submitted", "Save profile" → "Saved". */
const doneLabel = (label: string) =>
  /^submit|apply|register|request/i.test(label) ? "Submitted" : /^(email|send)/i.test(label) ? "Sent" : /^(save|update)/i.test(label) ? "Saved" : "Done";

export function AutoForm({ fields, url, method = "POST", initial, extra, submitLabel = "Save", successMessage = "Saved.", redirect, refresh, reset, hard, columns, sticky, footer, secondary, steps, onValues, onSaved, preview, draft }: Props) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(0);
  const last = steps ? steps.length - 1 : 0;
  const stepOf = (name: string) => { const i = steps?.findIndex((s) => s.fields.includes(name)) ?? -1; return i < 0 ? last : i; };
  // The first control in step i that fails the browser's own checks (required, email, minlength…).
  const invalidIn = (i: number) => [...(formRef.current?.querySelectorAll<HTMLInputElement>(`[data-step="${i}"] :is(input, select, textarea)`) ?? [])].find((el) => !el.checkValidity());
  function goTo(i: number, focus?: HTMLInputElement) {
    setStep(i);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (focus) focus.reportValidity();
    });
  }
  function next() {
    const bad = invalidIn(step);
    if (bad) { bad.reportValidity(); return; }
    goTo(step + 1);
  }
  const [values, setValues] = useState<Values>(() => initialValues(fields, initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false); // the button reads "✓ Saved" for a moment after a successful submit
  const hydrated = useHydrated();
  useEffect(() => { onValues?.(values); }, [values, onValues]);
  // Restore a draft once on load (after hydration, so the server HTML still matches), then save each change the
  // person makes. "Save draft" does the same on demand and says so.
  const touched = useRef(false);
  useEffect(() => {
    if (!draft) return;
    try {
      const saved = localStorage.getItem(`cortex-draft:${draft}`);
      if (saved) { setValues((cur) => ({ ...cur, ...JSON.parse(saved) })); setMessage({ kind: "ok", text: "Draft restored from this device." }); }
    } catch {}
  }, [draft]);
  useEffect(() => {
    if (draft && touched.current) try { localStorage.setItem(`cortex-draft:${draft}`, JSON.stringify(values)); } catch {}
  }, [draft, values]);
  function saveDraft() {
    try {
      localStorage.setItem(`cortex-draft:${draft}`, JSON.stringify(values));
      touched.current = true;
      setMessage({ kind: "ok", text: `Draft saved at ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. Finish it any time on this device.` });
    } catch { setMessage({ kind: "err", text: "This browser won’t let us save a draft. Keep the page open, or submit when ready." }); }
  }
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 2500);
    return () => clearTimeout(t);
  }, [done]);

  const clearFieldErrors = (name: string) => setErrors((current) => {
    const next = { ...current };
    for (const key of Object.keys(next)) {
      if (key === name || key.startsWith(`${name}.`) || name.startsWith(`${key}.`)) delete next[key];
    }
    return next;
  });
  const set = (name: string, v: unknown) => {
    touched.current = true;
    setDone(false);
    setMessage((current) => current?.kind === "err" ? null : current);
    setValues((cur) => { const n = structuredClone(cur); setDeep(n, name, v); return n; });
    clearFieldErrors(name);
  };

  async function upload(name: string, file: File) {
    touched.current = true;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const r = await api<{ url: string }>("/api/me/upload", { form });
      if (fields.find((f) => f.name === name)?.type === "images") {
        // a gallery: add to the list (functional, so several uploads in a row all land)
        setDone(false);
        setValues((cur) => { const n = structuredClone(cur); const list = getDeep(n, name); setDeep(n, name, [...(Array.isArray(list) ? list : []), r.url]); return n; });
        clearFieldErrors(name);
      } else set(name, r.url);
    } catch (e) {
      setErrors((x) => ({ ...x, [name]: e instanceof ApiError ? e.message : "Upload failed." }));
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (steps) {
      if (step < last) { next(); return; } // Enter in a field moves on rather than submitting early
      for (let i = 0; i <= last; i++) { const bad = invalidIn(i); if (bad) { goTo(i, bad); return; } }
    }
    if (preview) { setMessage({ kind: "ok", text: "Preview: the answers pass every check. Nothing was sent." }); return; }
    const trap = new FormData(e.currentTarget).get("_cortex_hp");
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      const payload = toPayload(fields, values, extra);
      payload._cortex_hp = typeof trap === "string" ? trap : "";
      const res = await api<Record<string, string>>(url, { method, body: payload });
      setDone(true);
      // The button itself says "Saved"; only a message that tells the user something more is shown beside it.
      setMessage(successMessage === "Saved." ? null : { kind: "ok", text: successMessage });
      if (reset) setValues(initialValues(fields, {}));
      if (draft) { touched.current = false; try { localStorage.removeItem(`cortex-draft:${draft}`); } catch {} }
      onSaved?.();
      const dest = redirect?.replace(/\{(\w+)\}/g, (_, k) => res[k] ?? "");
      if (dest && hard) { window.location.assign(dest); return; }
      if (dest) router.push(dest);
      if (refresh ?? !redirect) router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields ?? {});
        setMessage({ kind: "err", text: err.message });
        const firstBad = Object.keys(err.fields ?? {})[0];
        if (steps && firstBad) goTo(stepOf(firstBad)); // show the step holding the field the server rejected
      } else setMessage({ kind: "err", text: "Network problem. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form method="post" onSubmit={onSubmit} ref={formRef} noValidate={!!steps} className={steps ? "stepped-form" : undefined}>
      <input type="text" name="_cortex_hp" className="honeypot" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      {steps && (
        <ol className="form-steps" style={{ gridTemplateColumns: `repeat(${steps.length - 1}, minmax(0, 1fr)) auto` }}>
          {steps.map((s, i) => (
            <li key={s.title} className={i === step ? "on" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined}>
              <button type="button" disabled={i > step} onClick={() => i < step && goTo(i)} aria-label={`Step ${i + 1}: ${s.title}${i < step ? " (done)" : ""}`}>
                <span className="n" aria-hidden="true">{i < step ? "✓" : i + 1}</span>
                <span className="t">{s.title}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {message?.kind === "err" && <div className="alert error" role="alert">{message.text}</div>}
      <div className={columns ? "form-grid" : "form-stack"}>
        {fields.map((f, fi) => {
          const id = `f-${f.name.replace(/\./g, "-")}`;
          const err = errors[f.name];
          const val = getDeep(values, f.name);
          const common = { id, name: f.name, required: !!f.required && f.type !== "image", "aria-invalid": err ? true : undefined, "aria-describedby": err ? `${id}-err` : undefined } as const;
          return (
            <Fragment key={f.name}>
            {f.section && fields.findIndex((x) => x.section === f.section) === fi && <h3 className="form-section">{f.section}</h3>}
            <div className={`field ${f.full || f.type === "textarea" || f.type === "checkbox" ? "full" : ""}`} data-step={steps ? stepOf(f.name) : undefined} hidden={!!steps && stepOf(f.name) !== step}>
              {f.type === "checkbox" ? (
                <label className="check">
                  <input type="checkbox" {...common} checked={!!val} onChange={(e) => set(f.name, e.target.checked)} />
                  <span>
                    {f.label}
                    {f.help && <span className="help" style={{ display: "block" }}>{f.help}</span>}
                  </span>
                </label>
              ) : (
                <>
                  {f.type === "image" || f.type === "images" || f.type === "radio" || f.type === "checkboxes" ? <span className="label" id={`${id}-label`}>{f.label}{f.required && <span aria-hidden="true" style={{ color: "var(--accent)" }}> *</span>}</span> : (
                    <label htmlFor={id}>
                      {f.label}
                      {f.required && <span aria-hidden="true" style={{ color: "var(--accent)" }}> *</span>}
                    </label>
                  )}
                  {f.type === "textarea" ? (
                    <>
                      <textarea className="input" {...common} rows={f.rows ?? 4} placeholder={f.placeholder} minLength={f.min ?? undefined} maxLength={f.max ?? undefined} value={String(val ?? "")} onChange={(e) => set(f.name, e.target.value)} />
                      {f.max ? <span className="help count" aria-live="polite">{String(val ?? "").length} / {f.max}</span> : null}
                    </>
                  ) : f.type === "radio" || f.type === "checkboxes" ? (
                    <div className="choices" role={f.type === "radio" ? "radiogroup" : "group"} aria-labelledby={`${id}-label`} aria-invalid={err ? true : undefined} aria-describedby={err ? `${id}-err` : undefined}>
                      {f.options?.map((o, i) => {
                        const picked = Array.isArray(val) ? val.includes(o.value) : val === o.value;
                        const full = f.type === "checkboxes" && !!f.max && !picked && Array.isArray(val) && val.length >= f.max;
                        return (
                          <label key={o.value} className={`check choice${picked ? " on" : ""}`}>
                            <input
                              type={f.type === "radio" ? "radio" : "checkbox"}
                              id={i === 0 ? id : undefined}
                              name={f.name}
                              value={o.value}
                              required={f.type === "radio" && !!f.required}
                              aria-invalid={err ? true : undefined}
                              aria-describedby={err ? `${id}-err` : undefined}
                              checked={picked}
                              disabled={full}
                              onChange={(e) => f.type === "radio" ? set(f.name, o.value) : set(f.name, e.target.checked ? [...(Array.isArray(val) ? val : []), o.value] : (val as string[]).filter((x) => x !== o.value))}
                            />
                            <span>{o.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : f.type === "combo" || f.type === "tags" ? (
                    <Combobox id={id} value={f.type === "tags" ? (Array.isArray(val) ? val as string[] : []) : String(val ?? "")} onChange={(v) => set(f.name, v)} options={f.options ?? []}
                      multiple={f.type === "tags"} placeholder={f.placeholder} none={f.none} creatable={f.creatable} create={f.create} max={f.type === "tags" ? f.max ?? undefined : undefined}
                      invalid={!!err} describedBy={err ? `${id}-err` : undefined} />
                  ) : f.type === "accounts" ? (
                    <AccountsField id={id} value={Array.isArray(val) ? val as string[] : []} onChange={(v) => set(f.name, v)} placeholder={f.placeholder} />
                  ) : f.type === "select" ? (
                    <select className="input" {...common} value={String(val ?? "")} onChange={(e) => set(f.name, e.target.value)}>
                      <option value="">{f.placeholder ?? "Select…"}</option>
                      {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : f.type === "images" ? (
                    <div className="stack" style={{ gap: 10 }}>
                      {Array.isArray(val) && val.length > 0 && (
                        <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
                          {(val as string[]).map((src, k) => (
                            <span key={src + k} style={{ position: "relative" }}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={src} alt="" width={72} height={72} style={{ objectFit: "cover", border: "1px solid var(--line)", borderRadius: 4 }} />
                              <button type="button" className="thumb-x" aria-label={`Remove photo ${k + 1}`} onClick={() => set(f.name, (val as string[]).filter((_, j) => j !== k))}>×</button>
                              {k > 0 && <button type="button" className="thumb-first" title="Move to first (the album cover)" aria-label={`Move photo ${k + 1} to first`} onClick={() => set(f.name, [src, ...(val as string[]).filter((_, j) => j !== k)])}>↖</button>}
                            </span>
                          ))}
                        </div>
                      )}
                      <FilePicker id={id} label="Add photos" multiple onFile={(file) => upload(f.name, file)} />
                    </div>
                  ) : f.type === "image" ? (
                    <div className="row">
                      {typeof val === "string" && val && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={val} alt="" width={56} height={56} style={{ objectFit: "cover", border: "1px solid var(--line)" }} />
                      )}
                      <FilePicker id={id} label="Choose image" onFile={(file) => upload(f.name, file)} />
                      {typeof val === "string" && val && <button type="button" className="btn sm" onClick={() => set(f.name, "")}>Remove</button>}
                    </div>
                  ) : (
                    <input
                      className="input"
                      {...common}
                      type={f.type === "list" ? "text" : f.type ?? "text"}
                      {...(f.type === "number" ? { min: f.min ?? undefined, max: f.max ?? undefined } : f.type !== "list" && f.type !== "date" && f.type !== "datetime-local" ? { minLength: f.min ?? undefined, maxLength: f.max ?? undefined } : {})}
                      placeholder={f.placeholder ?? (f.type === "list" ? "Comma-separated" : undefined)}
                      autoComplete={f.autoComplete}
                      value={String(val ?? "")}
                      onChange={(e) => set(f.name, e.target.value)}
                    />
                  )}
                  {f.help && <span className="help">{f.help}</span>}
                </>
              )}
              {err && <span className="err" id={`${id}-err`}>{err}</span>}
            </div>
            </Fragment>
          );
        })}
      </div>
      <div className={`row form-actions${sticky ? " sticky" : ""}`} style={{ marginTop: 22 }}>
        {steps && step > 0 && <button type="button" className="btn" onClick={() => goTo(step - 1)}>← Back</button>}
        {steps && step < last ? (
          <button key="next" type="button" className="btn primary" disabled={!hydrated} onClick={(e) => { e.preventDefault(); next(); }}>Next: {steps[step + 1].title} →</button>
        ) : (
        <button key="submit" className={`btn primary ${done ? "is-done" : ""}`} type="submit" disabled={busy || !hydrated} aria-busy={busy || undefined}>
          {busy ? "Saving…" : done ? <><span aria-hidden="true">✓</span> {doneLabel(submitLabel)}</> : submitLabel}
        </button>
        )}
        {draft && <button type="button" className="btn" disabled={busy || !hydrated} onClick={saveDraft}>Save draft</button>}
        {secondary}
        <span className="form-note ok small" role="status">{message?.kind === "ok" ? message.text : ""}</span>
      </div>
      {footer}
    </form>
  );
}
