"use client";

import { useId, useRef, useState } from "react";

type Props = {
  id?: string;
  accept?: string;
  label?: string;
  onFile: (file: File) => void | Promise<void>;
  /** Pick several at once; onFile runs for each, one after another. */
  multiple?: boolean;
};

export function FilePicker({ id, accept = "image/png,image/jpeg,image/webp,image/gif", label = "Choose image", onFile, multiple }: Props) {
  const [filename, setFilename] = useState("");
  const generatedId = useId().replace(/:/g, "");
  const inputId = id ?? `file-${generatedId}`;
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="file-picker">
      <input
        ref={input}
        id={inputId}
        className="file-picker-input"
        type="file"
        accept={accept}
        multiple={multiple}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (!files.length) return;
          setFilename(files.length === 1 ? files[0].name : `${files.length} files`);
          void (async () => { for (const f of files) await onFile(f); })();
          event.target.value = "";
        }}
      />
      <button type="button" className="btn sm file-picker-button" aria-controls={inputId} onClick={() => input.current?.click()}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 16V4m0 0L8 8m4-4 4 4" /><path d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" />
        </svg>
        {label}
      </button>
      <span className="file-picker-name" aria-live="polite">{filename || "No file selected"}</span>
    </div>
  );
}
