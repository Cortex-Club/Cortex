"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";

export function MediaUploader() {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  return (
    <div className="card">
      <label className="label" htmlFor="up">Upload an image (PNG, JPEG, WebP, GIF · max 3 MB)</label>
      <input id="up" type="file" className="input" accept="image/png,image/jpeg,image/webp,image/gif" onChange={async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const form = new FormData();
        form.append("file", file);
        try { const r = await api<{ url: string }>("/api/me/upload", { form }); setMsg(`Uploaded: ${r.url}`); router.refresh(); }
        catch (er) { setMsg(er instanceof ApiError ? er.message : "Upload failed."); }
        e.target.value = "";
      }} />
      {msg && <p className="small" role="status">{msg}</p>}
    </div>
  );
}
