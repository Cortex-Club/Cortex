"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api-client";

export type ComboOption = { value: string; label: string; sub?: string; avatar?: string | null };

/** "Add new" for a single pick: the typed text is POSTed to `url` as `{ [field]: text }` and the response's
 *  `returns` key becomes the value (e.g. a new division's id). Without it the typed text itself is the value. */
export type ComboCreate = { url: string; field: string; returns: string; noun: string };

type Props = {
  id: string;
  value: string | string[];
  onChange: (value: string | string[]) => void;
  options: ComboOption[];
  multiple?: boolean;
  placeholder?: string;
  none?: string; // single pick: an explicit "nothing" choice with this label (value "")
  creatable?: boolean; // the typed text can be chosen even when it is not in the list
  create?: ComboCreate;
  max?: number;
  invalid?: boolean;
  describedBy?: string;
};

const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
const Face = ({ o }: { o: ComboOption }) => o.avatar === undefined ? null : o.avatar
  // eslint-disable-next-line @next/next/no-img-element
  ? <img className="cb-face" src={o.avatar} alt="" width={28} height={28} />
  : <span className="cb-face" aria-hidden="true">{initials(o.label)}</span>;

/**
 * A searchable dropdown: one value, or several shown as chips. Type to filter (label, sub-line and value), arrow keys
 * to move, Enter to pick, Escape to close. With `creatable` or `create` the typed text can be added when nothing
 * matches. Follows the ARIA combobox pattern: the text box owns a listbox of options.
 */
export function Combobox({ id, value, onChange, options, multiple, placeholder, none, creatable, create, max, invalid, describedBy }: Props) {
  const list = useId();
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listEl = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [added, setAdded] = useState<ComboOption[]>([]); // created here, shown by name until the page reloads its list
  const picked = multiple ? (Array.isArray(value) ? value : []) : [];
  const single = multiple ? "" : String(value ?? "");
  const known = useMemo(() => new Map([...added, ...options].map((o) => [o.value, o])), [options, added]);
  const current = known.get(single) ?? (single ? { value: single, label: single } : null);

  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => {
    const rest = options.filter((o) => !picked.includes(o.value) && (!needle || `${o.label} ${o.sub ?? ""} ${o.value}`.toLowerCase().includes(needle)));
    return (none !== undefined && !multiple && !needle ? [{ value: "", label: none }, ...rest] : rest).slice(0, 80);
  }, [options, picked, needle, none, multiple]);
  const exact = options.some((o) => o.label.toLowerCase() === needle || o.value.toLowerCase() === needle) || picked.some((p) => p.toLowerCase() === needle);
  const canAdd = (creatable || !!create) && !!needle && !exact && !(max && picked.length >= max);
  const rows = canAdd ? [...shown, { value: "\u0000add", label: q.trim() }] : shown;

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) { setOpen(false); setQ(""); } };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  // The list lives in the top layer (popover), so a panel's overflow can't cut it off. It follows its box on scroll
  // and resize, and opens upward when there is more room above.
  useLayoutEffect(() => {
    const ul = listEl.current, box = root.current?.firstElementChild as HTMLElement | null;
    if (!open || !ul || !box) return;
    try { ul.showPopover(); } catch { /* already shown */ }
    const place = () => {
      const r = box.getBoundingClientRect();
      const below = innerHeight - r.bottom - 12, above = r.top - 12;
      const up = below < 200 && above > below;
      Object.assign(ul.style, { left: `${r.left}px`, width: `${r.width}px`, maxHeight: `${Math.min(280, up ? above : below)}px`,
        top: up ? "auto" : `${r.bottom + 6}px`, bottom: up ? `${innerHeight - r.top + 6}px` : "auto" });
    };
    place();
    addEventListener("scroll", place, true);
    addEventListener("resize", place);
    return () => { removeEventListener("scroll", place, true); removeEventListener("resize", place); };
  }, [open]);
  useEffect(() => setActive(0), [needle]);
  useEffect(() => { document.getElementById(`${list}-${active}`)?.scrollIntoView({ block: "nearest" }); }, [active, list]);

  async function choose(o: ComboOption) {
    setErr("");
    let v = o.value;
    if (v === "\u0000add") {
      const text = q.trim();
      if (create) {
        setBusy(true);
        try { v = String((await api<Record<string, unknown>>(create.url, { method: "POST", body: { [create.field]: text } }))[create.returns]); setAdded((a) => [...a, { value: v, label: text }]); }
        catch (e) { setErr(e instanceof ApiError ? e.message : `Could not add the ${create.noun}.`); setBusy(false); return; }
        setBusy(false);
      } else v = text;
    }
    if (multiple) { onChange([...picked, v]); setQ(""); input.current?.focus(); }
    else { onChange(v); setQ(""); setOpen(false); }
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, rows.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { if (open && rows[active]) { e.preventDefault(); void choose(rows[active]); } else if (!open) { e.preventDefault(); setOpen(true); } }
    else if (e.key === "Escape") { if (open) { e.preventDefault(); setOpen(false); setQ(""); } }
    else if (e.key === "Backspace" && multiple && !q && picked.length) onChange(picked.slice(0, -1));
    else if (e.key === "," && multiple && canAdd) { e.preventDefault(); void choose(rows[rows.length - 1]); }
  }

  return (
    <div ref={root} className={`cb${open ? " open" : ""}${multiple ? " multi" : ""}`} data-invalid={invalid || undefined}
      onBlur={(e) => {
        if (root.current?.contains(e.relatedTarget as Node | null)) return;
        // Typed into a single "type your own" box and moved on without picking: keep what was typed (a matching option wins).
        const text = q.trim();
        if (text && creatable && !create && !multiple) onChange(options.find((o) => o.label.toLowerCase() === text.toLowerCase())?.value ?? text);
        setOpen(false); setQ("");
      }}>
      <div className="cb-box input" onClick={() => { setOpen(true); input.current?.focus(); }}>
        {multiple && picked.map((p) => (
          <span key={p} className="chip on cb-chip">{known.get(p)?.label ?? p}
            <button type="button" aria-label={`Remove ${known.get(p)?.label ?? p}`} onClick={(e) => { e.stopPropagation(); onChange(picked.filter((x) => x !== p)); }}>×</button>
          </span>
        ))}
        {!multiple && current && !q && <span className="cb-current"><Face o={current} /><span>{current.label}</span></span>}
        <input
          ref={input} id={id} className="cb-input" role="combobox" aria-expanded={open} aria-controls={list} aria-autocomplete="list"
          aria-activedescendant={open && rows[active] ? `${list}-${active}` : undefined} aria-invalid={invalid || undefined} aria-describedby={describedBy}
          value={q} placeholder={multiple ? (picked.length ? "" : placeholder) : current ? "" : (placeholder ?? none ?? "Select…")}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey} autoComplete="off" disabled={busy}
        />
        <span className="cb-caret" aria-hidden="true" />
      </div>
      {open && (
        <ul ref={listEl} popover="manual" className="cb-list" id={list} role="listbox" aria-multiselectable={multiple || undefined}>
          {rows.map((o, i) => (
            <li key={o.value} id={`${list}-${i}`} role="option" aria-selected={!multiple && o.value === single} className={`${i === active ? "active" : ""}${o.value === "" ? " none" : ""}`}
              onPointerDown={(e) => e.preventDefault()} onClick={() => void choose(o)} onPointerEnter={() => setActive(i)}>
              {o.value === "\u0000add"
                ? <span className="cb-add">+ {create ? `Add ${create.noun}` : "Add"} “{o.label}”</span>
                : <><Face o={o} /><span>{o.label}{o.sub && <small>{o.sub}</small>}</span>{!multiple && o.value === single && <span className="cb-tick" aria-hidden="true">✓</span>}</>}
            </li>
          ))}
          {!rows.length && <li className="cb-empty" role="presentation">{needle ? "No match." : "Nothing to choose."}</li>}
        </ul>
      )}
      {busy && <span className="help">Adding…</span>}
      {err && <span className="err">{err}</span>}
    </div>
  );
}
