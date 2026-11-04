"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { FilePicker } from "@/components/ui/file-picker";

export function MediaUploader() {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  return (
    <div className="card">
      <span className="label">Upload an image (PNG, JPEG, WebP, GIF · max 3 MB)</span>
      <FilePicker id="up" label="Choose image" onFile={async (file) => {
        const form = new FormData();
        form.append("file", file);
        try { const r = await api<{ url: string }>("/api/me/upload", { form }); setMsg(`Uploaded: ${r.url}`); router.refresh(); }
        catch (er) { setMsg(er instanceof ApiError ? er.message : "Upload failed."); }
      }} />
      {msg && <p className="small" role="status">{msg}</p>}
    </div>
  );
}
