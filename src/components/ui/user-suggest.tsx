"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Avatar } from "./misc";

type Hit = { id: string; email: string; name?: string; slug?: string; avatarUrl: string | null; status: string };

/** Bold the first case-insensitive match of `term` inside `text`. One span, so a flex parent doesn't gap the pieces. */
function Mark({ text, term }: { text: string; term: string }) {
  const t = term.replace(/^@/, "");
  const i = t ? text.toLowerCase().indexOf(t.toLowerCase()) : -1;
  if (i < 0) return <span>{text}</span>;
  return <span>{text.slice(0, i)}<b>{text.slice(i, i + t.length)}</b>{text.slice(i + t.length)}</span>;
}

/**
 * The admin account search box with live suggestions underneath. Picking one puts that account's email in the box
 * and submits the surrounding form, so the list narrows to that person. Arrow keys, Enter and Escape work.
 * With `onChange` the box is controlled instead (a form field): picking fills in the email and does not submit.
 * With `onPick` picking hands over the account instead.
 */
export function UserSuggest({ id, name, defaultValue, placeholder, value, onChange, onPick }: { id: string; name: string; defaultValue?: string; placeholder?: string; value?: string; onChange?: (v: string) => void; onPick?: (h: Hit) => void }) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [term, setTerm] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [busy, setBusy] = useState(false); // a lookup is in flight, so "No matching accounts" would be premature

  useEffect(() => {
    const q = term.trim();
    if (!q) { setHits([]); setBusy(false); return; }
    setBusy(true);
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/users?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (!res.ok) { setBusy(false); return; }
        const data = (await res.json()) as { items: Hit[] };
        setHits(data.items.slice(0, 6));
        setActive(-1);
        setBusy(false);
      } catch { /* aborted by the next keystroke, or offline: keep the last suggestions */ }
    }, 150);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [term]);

  const pick = (h: Hit) => {
    setOpen(false);
    if (onPick) return onPick(h);
    if (onChange) return onChange(h.email);
    const el = input.current!;
    el.value = h.email;
    el.form?.requestSubmit();
  };

  const shown = open && term.trim() !== "";
  return (
    <div className="suggest">
      <input
        ref={input}
        id={id}
        name={name}
        type="search"
        className="input"
        autoComplete="off"
        spellCheck={false}
        {...(onChange ? { value: value ?? "" } : { defaultValue })}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={shown && hits.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(e) => { onChange?.(e.target.value); setTerm(e.target.value); setOpen(true); }}
        onFocus={(e) => { setTerm(e.target.value); setOpen(true); }} // the box may have been cleared or filled by the form
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (!shown) return;
          if (e.key === "Escape") { e.preventDefault(); setOpen(false); return; } // close the list, keep the text
          if (!hits.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % hits.length); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a <= 0 ? hits.length : a) - 1); }
          else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(hits[active]); }
        }}
      />
      {shown && (
        <ul id={listId} role="listbox" className="suggest-list" aria-label="Matching accounts">
          {hits.length === 0 && <li className="suggest-empty" role="presentation">{busy ? "Searching…" : "No matching accounts"}</li>}
          {hits.map((h, i) => (
            <li
              key={h.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? "active" : undefined}
              onMouseDown={(e) => e.preventDefault()} // keep focus in the box so blur doesn't close the list first
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(h)}
            >
              <Avatar name={h.name ?? h.email} src={h.avatarUrl} />
              <span className="suggest-text">
                <span><Mark text={h.name ?? h.email} term={term.trim()} />{h.status !== "active" && <span className="chip solid">{h.status}</span>}</span>
                <small>{h.slug ? <>@<Mark text={h.slug} term={term.trim()} /> · </> : null}<Mark text={h.email} term={term.trim()} /></small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Several accounts as removable chips, added by searching: the "To" line of an admin email. */
export function AccountsField({ id, value, onChange, placeholder }: { id: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [text, setText] = useState("");
  const names = useRef(new Map<string, string>());
  return (
    <div onKeyDownCapture={(e) => { if (e.key === "Enter") e.preventDefault(); }}>{/* Enter picks a suggestion, never sends the email */}
      {value.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
          {value.map((em) => (
            <span key={em} className="chip on cb-chip" title={em}>{names.current.get(em) ?? em}
              <button type="button" aria-label={`Remove ${names.current.get(em) ?? em}`} onClick={() => onChange(value.filter((x) => x !== em))}>×</button>
            </span>
          ))}
        </div>
      )}
      <UserSuggest id={id} name={`${id}-search`} value={text} onChange={setText} placeholder={placeholder}
        onPick={(h) => { names.current.set(h.email, h.name ?? h.email); if (!value.includes(h.email)) onChange([...value, h.email]); setText(""); }} />
    </div>
  );
}
