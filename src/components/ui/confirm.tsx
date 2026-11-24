"use client";

import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

type Opts = { message: string; reason?: string; confirmLabel?: string; danger?: boolean };

/**
 * In-page replacement for window.confirm / window.prompt: a themed modal <dialog> (focus trap, Esc and backdrop
 * close it for free). Resolves to null when cancelled, otherwise to the typed reason ("" when none was asked for).
 */
export function confirmDialog(opts: Opts): Promise<string | null> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const finish = (v: string | null) => { resolve(v); root.unmount(); host.remove(); };
    root.render(<ConfirmDialog {...opts} onClose={finish} />);
  });
}

function ConfirmDialog({ message, reason, confirmLabel, danger, onClose }: Opts & { onClose: (v: string | null) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  useEffect(() => { ref.current?.showModal(); }, []);
  // Name the action on the button ("Delete this file?" → "Delete") instead of a generic OK.
  const verb = message.match(/^(Delete|Remove|Archive|Vacate|Deactivate|Disconnect|Cancel|Leave|Sign out|Turn off)\b/)?.[1];
  const label = confirmLabel ?? (verb ? (verb === "Cancel" ? "Yes, cancel" : verb) : reason !== undefined ? "Send" : "Confirm");
  const isDanger = danger ?? !!verb;
  return (
    <dialog ref={ref} className="confirm-dialog" aria-labelledby="confirm-dialog-msg"
      onClose={() => onClose(ref.current?.returnValue === "ok" ? text : null)}
      onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
      <form method="dialog" onSubmit={() => { if (ref.current) ref.current.returnValue = "ok"; }}>
        <p id="confirm-dialog-msg" className="confirm-dialog-msg">{reason ?? message}</p>
        {reason !== undefined && (
          <textarea className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} autoFocus aria-labelledby="confirm-dialog-msg" />
        )}
        <div className="confirm-dialog-actions">
          <button type="button" className="btn sm" onClick={() => ref.current?.close()} autoFocus={reason === undefined}>Cancel</button>
          <button type="submit" className={`btn sm ${isDanger ? "danger solid" : "primary"}`}>{label}</button>
        </div>
      </form>
    </dialog>
  );
}
