"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { Markdown } from "./ui/markdown";
import { Act } from "./ui/act";
import { FilePicker } from "./ui/file-picker";

type Initial = { id?: string; title: string; content: string; excerpt: string; coverUrl: string | null; categoryId: string | null; tags: string[]; references: { title: string; url: string }[]; status: string; slug?: string };

const TOOLS: { label: string; title: string; wrap?: [string, string]; line?: string }[] = [
  { label: "B", title: "Bold", wrap: ["**", "**"] },
  { label: "I", title: "Italic", wrap: ["*", "*"] },
  { label: "H2", title: "Heading", line: "## " },
  { label: "H3", title: "Subheading", line: "### " },
  { label: "“ ”", title: "Quote", line: "> " },
  { label: "• List", title: "Bulleted list", line: "- " },
  { label: "1. List", title: "Numbered list", line: "1. " },
  { label: "</>", title: "Inline code", wrap: ["`", "`"] },
  { label: "Code block", title: "Code block", wrap: ["\n```python\n", "\n```\n"] },
  { label: "Link", title: "Link", wrap: ["[", "](https://)"] },
];

export function PostEditor({ initial, categories }: { initial: Initial; categories: { id: string; name: string }[] }) {
  const router = useRouter();
  const area = useRef<HTMLTextAreaElement>(null);
  const [f, setF] = useState({ ...initial, tags: initial.tags.join(", ") });
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(next)) if (key === k || key.startsWith(`${String(k)}.`)) delete next[key];
      return next;
    });
  };

  function fieldLabel(key: string) {
    const reference = key.match(/^references\.(\d+)\.(title|url)$/);
    if (reference) return `Reference ${Number(reference[1]) + 1} ${reference[2]}`;
    if (/^tags(?:\.\d+)?$/.test(key)) return "Tags";
    return ({ title: "Title", content: "Article body", excerpt: "Summary", coverUrl: "Cover image", categoryId: "Category" } as Record<string, string>)[key] ?? key;
  }

  function focusField(key: string) {
    const reference = key.match(/^references\.(\d+)\.(title|url)$/);
    const id = reference
      ? `reference-${reference[1]}-${reference[2]}`
      : /^tags(?:\.\d+)?$/.test(key)
        ? "tags"
        : ({ categoryId: "cat", coverUrl: "cover-field" } as Record<string, string>)[key] ?? key;
    const container = document.getElementById(id);
    const target = container?.matches("input, textarea, select, button")
      ? container
      : container?.querySelector<HTMLElement>("input, textarea, select, button");
    container?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    target?.focus({ preventScroll: true });
  }

  function apply(t: (typeof TOOLS)[number]) {
    const el = area.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e, value } = el;
    const sel = value.slice(s, e) || "text";
    let next: string, caret: number;
    if (t.wrap) {
      next = value.slice(0, s) + t.wrap[0] + sel + t.wrap[1] + value.slice(e);
      caret = s + t.wrap[0].length + sel.length;
    } else {
      const ls = value.lastIndexOf("\n", s - 1) + 1;
      next = value.slice(0, ls) + t.line + value.slice(ls);
      caret = e + (t.line?.length ?? 0);
    }
    set("content", next);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(caret, caret); });
  }

  async function uploadCover(file: File) {
    const form = new FormData();
    form.append("file", file);
    try {
      const r = await api<{ url: string }>("/api/me/upload", { form });
      set("coverUrl", r.url);
    } catch (e) {
      setErrors((x) => ({ ...x, coverUrl: e instanceof ApiError ? e.message : "Upload failed." }));
    }
  }

  async function save(status: "draft" | "published") {
    setBusy(true);
    setErrors({});
    setMsg(null);
    try {
      const body = {
        title: f.title,
        content: f.content,
        excerpt: f.excerpt || undefined,
        coverUrl: f.coverUrl || null,
        categoryId: f.categoryId || null,
        tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
        references: f.references.filter((r) => r.title && r.url),
        status,
      };
      const r = f.id ? await api<{ slug: string }>(`/api/posts/${f.id}`, { method: "PATCH", body }) : await api<{ id: string; slug: string }>("/api/posts", { body });
      if (status === "published") router.push(`/insights/${r.slug}`);
      else if (!f.id && "id" in r) router.replace(`/insights/edit/${r.id}`);
      else { setMsg({ kind: "ok", text: "Draft saved." }); router.refresh(); }
    } catch (e) {
      if (e instanceof ApiError) {
        const fields = e.fields ?? {};
        setErrors(fields);
        setMsg({ kind: "err", text: e.message });
        const firstField = Object.keys(fields)[0];
        if (firstField) requestAnimationFrame(() => focusField(firstField));
      } else setMsg({ kind: "err", text: "Network problem. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="editor">
      <div>
        {msg && <div className={`alert ${msg.kind === "ok" ? "ok" : "error"}`} role={msg.kind === "err" ? "alert" : "status"}>
          {msg.text}
          {msg.kind === "err" && Object.keys(errors).length > 0 && (
            <ul style={{ margin: "8px 0 0", paddingLeft: 20 }}>
              {Object.entries(errors).map(([key, error]) => (
                <li key={key}>
                  <button type="button" onClick={() => focusField(key)} style={{ padding: 0, border: 0, background: "none", color: "inherit", textAlign: "left", textDecoration: "underline", cursor: "pointer" }}>
                    {fieldLabel(key)}: {error}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>}
        <div className="field">
          <label htmlFor="title">Title</label>
          <input id="title" className="input" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={140} placeholder="A clear, specific title" aria-invalid={!!errors.title} aria-describedby={errors.title ? "title-error" : undefined} style={{ fontSize: "1.2rem", fontWeight: 700 }} />
          {errors.title && <span id="title-error" className="err" role="status">{errors.title}</span>}
        </div>
        <div className="row between" style={{ marginBottom: 8 }}>
          <span className="label">Article (Markdown)</span>
          <div className="seg" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "write"} className={tab === "write" ? "on" : ""} onClick={() => setTab("write")}>Write</button>
            <button type="button" role="tab" aria-selected={tab === "preview"} className={tab === "preview" ? "on" : ""} onClick={() => setTab("preview")}>Preview</button>
          </div>
        </div>
        {tab === "write" ? (
          <>
            <div className="md-toolbar" role="toolbar" aria-label="Formatting">
              {TOOLS.map((t) => <button key={t.title} type="button" title={t.title} aria-label={t.title} onClick={() => apply(t)}>{t.label}</button>)}
            </div>
            <textarea id="content" ref={area} className="input md-area" value={f.content} onChange={(e) => set("content", e.target.value)} aria-label="Article body" placeholder="Write in Markdown. Use headings, code blocks, lists and links." aria-invalid={!!errors.content} aria-describedby={errors.content ? "content-error" : undefined} />
          </>
        ) : (
          <div className="md-preview">{f.content.trim() ? <Markdown>{f.content}</Markdown> : <p className="muted">Nothing to preview yet.</p>}</div>
        )}
        {errors.content && <span id="content-error" className="err" role="status">{errors.content}</span>}
        <p className="small muted">Preview uses the same sanitised renderer as the published page. Raw HTML is not allowed.</p>
      </div>

      <aside className="stack" aria-label="Article settings">
        <div className="card">
          <div className="row">
            <button className="btn primary" disabled={busy} onClick={() => save("published")}>{f.status === "published" ? "Update & publish" : "Publish"}</button>
            <button className="btn" disabled={busy} onClick={() => save("draft")}>{f.status === "published" ? "Unpublish to draft" : "Save draft"}</button>
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>Status: <b style={{ color: "var(--fg)" }}>{f.status}</b></p>
          {f.id && <Act url={`/api/posts/${f.id}`} method="DELETE" confirm="Delete this article permanently?" redirect="/dashboard" className="btn sm danger">Delete article</Act>}
        </div>
        <div className="card">
          <div className="field">
            <label htmlFor="cat">Category</label>
            <select id="cat" className="input" value={f.categoryId ?? ""} onChange={(e) => set("categoryId", e.target.value || null)} aria-invalid={!!errors.categoryId} aria-describedby={errors.categoryId ? "category-error" : undefined}>
              <option value="">Uncategorised</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {errors.categoryId && <span id="category-error" className="err" role="status">{errors.categoryId}</span>}
          </div>
          <div className="field">
            <label htmlFor="tags">Tags</label>
            <input id="tags" className="input" value={f.tags} onChange={(e) => set("tags", e.target.value)} placeholder="transformers, attention" aria-invalid={Object.keys(errors).some((key) => /^tags(?:\.\d+)?$/.test(key))} />
            <span className="help">Comma-separated, up to 6.</span>
            {Object.entries(errors).filter(([key]) => /^tags(?:\.\d+)?$/.test(key)).map(([key, error]) => <span key={key} className="err" role="status">{error}</span>)}
          </div>
          <div className="field">
            <label htmlFor="excerpt">Summary (optional)</label>
            <textarea id="excerpt" className="input" rows={3} value={f.excerpt} onChange={(e) => set("excerpt", e.target.value)} maxLength={300} placeholder="Shown on cards. Defaults to the opening text." aria-invalid={!!errors.excerpt} aria-describedby={errors.excerpt ? "excerpt-error" : undefined} />
            {errors.excerpt && <span id="excerpt-error" className="err" role="status">{errors.excerpt}</span>}
          </div>
          <div className="field">
            <span id="cover-label" className="label">Cover image</span>
            {f.coverUrl && <img src={f.coverUrl} alt="" style={{ width: "100%", aspectRatio: "16/9", objectFit: "cover", border: "1px solid var(--line)" }} />}
            <div id="cover-field" role="group" aria-labelledby="cover-label" aria-describedby={errors.coverUrl ? "cover-error" : undefined}><FilePicker id="cover" label="Choose cover image" onFile={uploadCover} /></div>
            {f.coverUrl && <button type="button" className="btn sm" onClick={() => set("coverUrl", null)}>Remove cover</button>}
            {errors.coverUrl && <span id="cover-error" className="err" role="status">{errors.coverUrl}</span>}
          </div>
        </div>
        <div className="card">
          <span className="label">References &amp; sources</span>
          {f.references.map((r, i) => (
            <div key={i} className="stack" style={{ margin: "10px 0", paddingBottom: 10, borderBottom: "1px solid var(--line)" }}>
              <input id={`reference-${i}-title`} className="input" placeholder="Title" aria-label={`Reference ${i + 1} title`} value={r.title} onChange={(e) => set("references", f.references.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} aria-invalid={!!errors[`references.${i}.title`]} aria-describedby={errors[`references.${i}.title`] ? `reference-${i}-title-error` : undefined} />
              {errors[`references.${i}.title`] && <span id={`reference-${i}-title-error`} className="err" role="status">{errors[`references.${i}.title`]}</span>}
              <input id={`reference-${i}-url`} className="input" placeholder="https://…" aria-label={`Reference ${i + 1} URL`} value={r.url} onChange={(e) => set("references", f.references.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} aria-invalid={!!errors[`references.${i}.url`]} aria-describedby={errors[`references.${i}.url`] ? `reference-${i}-url-error` : undefined} />
              {errors[`references.${i}.url`] && <span id={`reference-${i}-url-error`} className="err" role="status">{errors[`references.${i}.url`]}</span>}
              <button type="button" className="btn sm" onClick={() => set("references", f.references.filter((_, j) => j !== i))}>Remove</button>
            </div>
          ))}
          <button type="button" className="btn sm" style={{ marginTop: 8 }} onClick={() => set("references", [...f.references, { title: "", url: "" }])} disabled={f.references.length >= 20}>+ Add reference</button>
        </div>
      </aside>
    </div>
  );
}
