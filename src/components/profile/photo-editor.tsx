"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { AVATAR_PRESETS } from "@/lib/avatars";
import { initials } from "@/lib/utils";

const TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const MAX_PICK = 15 * 1024 * 1024; // before we shrink it; the server's own cap applies to what we send
const SIDE = 512;

/**
 * A photo straight off a phone is often 4–12 MB, over the upload cap. Crop it to a square (a little above centre on
 * portraits, where faces are) and shrink it to 512px in the browser, so any normal photo uploads in a blink.
 */
async function squareImage(file: File): Promise<Blob> {
  if (!TYPES.includes(file.type)) throw new Error("Use a PNG, JPEG, WebP or GIF image.");
  if (file.size > MAX_PICK) throw new Error("That image is over 15 MB. Choose a smaller one.");
  let bmp: ImageBitmap;
  try { bmp = await createImageBitmap(file); } catch { throw new Error("We couldn't read that image. Try a different file."); }
  const side = Math.min(bmp.width, bmp.height);
  const out = Math.min(SIDE, side);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = out;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out, out);
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) * 0.35, side, side, 0, 0, out, out);
  bmp.close();
  const encode = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, 0.9));
  // Browsers that cannot encode WebP hand back a (large) PNG instead: use JPEG there.
  const webp = await encode("image/webp");
  const blob = webp?.type === "image/webp" ? webp : await encode("image/jpeg");
  if (!blob) throw new Error("We couldn't process that image. Try a different file.");
  return blob;
}

type Pending = { preview: string; blob?: Blob; src?: string };
type Props = {
  name: string;
  value: string;
  /** Persist the new photo ("" removes it). */
  onChange: (url: string) => void | Promise<void>;
  /** Settings: show a preview with Save / Cancel. Welcome: apply as soon as a photo is picked. */
  confirm?: boolean;
  note?: string;
};

/** Profile photo picker: a large circular preview, upload or drag and drop, illustrated avatars, remove. */
export function PhotoEditor({ name, value, onChange, confirm, note }: Props) {
  const ids = useId();
  const file = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [grid, setGrid] = useState(false);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const shown = pending ? pending.preview : value;

  // Free the object URL of a preview once it is replaced or the editor goes away.
  useEffect(() => () => { if (pending?.blob) URL.revokeObjectURL(pending.preview); }, [pending]);

  async function apply(p: Pending) {
    setBusy(true);
    setStatus(null);
    try {
      let url = p.src ?? "";
      if (p.blob) {
        const form = new FormData();
        form.append("file", p.blob, p.blob.type === "image/webp" ? "photo.webp" : "photo.jpg");
        form.append("alt", "Profile photo");
        url = (await api<{ url: string }>("/api/me/upload", { form })).url;
      }
      await onChange(url);
      setPending(null);
      setStatus({ ok: true, text: url ? "Photo updated." : "Photo removed." });
    } catch (e) {
      setStatus({ ok: false, text: e instanceof ApiError ? e.message : "Upload failed. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  function stage(p: Pending) {
    setPending(p);
    setStatus(null);
    if (!confirm) void apply(p);
  }

  async function take(f: File | undefined) {
    if (!f) return;
    try {
      const blob = await squareImage(f);
      stage({ preview: URL.createObjectURL(blob), blob });
    } catch (e) {
      setStatus({ ok: false, text: (e as Error).message });
    }
  }

  return (
    <div
      className={`photo-editor${drag ? " is-drag" : ""}`}
      aria-invalid={status?.ok === false || undefined}
      aria-describedby={status?.ok === false ? `${ids}-status` : undefined}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); if (!busy) void take(e.dataTransfer.files[0]); }}
    >
      <input ref={file} type="file" accept={TYPES.join(",")} hidden aria-invalid={status?.ok === false || undefined} aria-describedby={status?.ok === false ? `${ids}-status` : `${ids}-hint`} onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
      <button type="button" className="photo-circle" onClick={() => file.current?.click()} disabled={busy} aria-label="Upload a new profile photo" aria-invalid={status?.ok === false || undefined} aria-describedby={status?.ok === false ? `${ids}-status` : `${ids}-hint`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {shown ? <img src={shown} alt="" /> : <span className="photo-initials">{initials(name || "?")}</span>}
        <span className="photo-circle-cue" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
          {drag ? "Drop to use" : "Change"}
        </span>
        {busy && <span className="photo-circle-busy" aria-hidden="true" />}
      </button>

      <div className="photo-side">
        <div className="photo-actions">
          <button type="button" className="btn sm" onClick={() => file.current?.click()} disabled={busy} aria-invalid={status?.ok === false || undefined} aria-describedby={status?.ok === false ? `${ids}-status` : `${ids}-hint`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4m0 0L8 8m4-4 4 4" /><path d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" /></svg>
            Upload photo
          </button>
          <button type="button" className="btn sm" aria-expanded={grid} aria-controls={`${ids}-grid`} onClick={() => setGrid((g) => !g)} disabled={busy}>
            Choose an avatar
          </button>
          {shown && <button type="button" className="btn sm danger" onClick={() => stage({ preview: "", src: "" })} disabled={busy}>Remove</button>}
        </div>
        <p className="help" id={`${ids}-hint`}>JPG, PNG, WebP or GIF, up to 15 MB. Drag an image onto the circle, or click it. We crop it to a square.</p>
        {note && !pending && <p className="help">{note}</p>}
        {confirm && pending && (
          <div className="photo-confirm">
            <span className="help">{pending.src === "" ? "Your initials will show instead." : "Preview. Save to use this photo."}</span>
            <div className="row">
              <button type="button" className="btn sm primary" onClick={() => void apply(pending)} disabled={busy}>{busy ? "Saving…" : pending.src === "" ? "Remove photo" : "Save photo"}</button>
              <button type="button" className="btn sm" onClick={() => { setPending(null); setStatus(null); }} disabled={busy}>Cancel</button>
            </div>
          </div>
        )}
        <p id={`${ids}-status`} className={`photo-status${status ? (status.ok ? " ok" : " err") : ""}`} role="status" aria-live="polite">{status?.text}</p>
      </div>

      {grid && (
        <div className="avatar-grid" id={`${ids}-grid`} role="group" aria-label="Illustrated avatars">
          {AVATAR_PRESETS.map((p) => (
            <button key={p.src} type="button" className="avatar-pick" aria-pressed={shown === p.src} aria-label={p.name} title={p.name} disabled={busy}
              onClick={() => { stage({ preview: p.src, src: p.src }); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt="" width={64} height={64} loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Settings → Profile: saves the photo on its own, then refreshes so the header and cards show it. */
export function PhotoSettings({ name, initial }: { name: string; initial: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  return (
    <PhotoEditor name={name} value={value} confirm onChange={async (url) => {
      await api("/api/me/profile", { method: "PATCH", body: { avatarUrl: url || null } });
      setValue(url);
      router.refresh();
    }} />
  );
}
