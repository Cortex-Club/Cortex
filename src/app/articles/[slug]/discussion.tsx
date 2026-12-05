"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { Avatar, fmtDate } from "@/components/ui/misc";
import { VerifiedTick } from "@/components/ui/role-badge";
import { Act } from "@/components/ui/act";
import { ReportButton } from "./report-button";

type Node = {
  id: string;
  kind: string;
  body: string;
  status: string;
  createdAt: string;
  votes: number;
  voted: boolean;
  mine: boolean;
  author: { name: string; slug: string; avatarUrl: string | null; isMember: boolean };
  replies: Node[];
};

type Ctx = { postId: string; canParticipate: boolean; canReport: boolean; canModerate: boolean };

function Composer({ postId, parentId, placeholder, label, onDone, autoFocus }: { postId: string; parentId?: string; placeholder: string; label: string; onDone?: () => void; autoFocus?: boolean }) {
  const router = useRouter();
  const errorId = `discussion-comment-error-${useId().replace(/:/g, "")}`;
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const trap = new FormData(e.currentTarget).get("_cortex_hp");
        setBusy(true);
        setErr("");
        setInvalid(false);
        try {
          await api(`/api/posts/${postId}/comments`, { body: { body: text, parentId: parentId ?? null, _cortex_hp: typeof trap === "string" ? trap : "" } });
          setText("");
          onDone?.();
          router.refresh();
        } catch (er) {
          if (er instanceof ApiError) {
            const fieldError = er.fields?.body;
            setInvalid(!!fieldError);
            setErr(fieldError ?? er.message);
          } else setErr("Network problem.");
        } finally {
          setBusy(false);
        }
      }}
      className="stack"
    >
      <input type="text" name="_cortex_hp" className="honeypot" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <textarea className="input" rows={parentId ? 3 : 4} value={text} onChange={(e) => { setText(e.target.value); setInvalid(false); setErr(""); }} placeholder={placeholder} aria-label={label} autoFocus={autoFocus} maxLength={4000} aria-invalid={invalid || undefined} aria-describedby={err ? errorId : undefined} />
      {err && <div id={errorId} className="err small" role="alert" style={{ color: "var(--accent)" }}>{err}</div>}
      <div className="row">
        <button className="btn primary sm" disabled={busy || text.trim().length < 3}>{busy ? "Posting…" : label}</button>
        {onDone && <button type="button" className="btn sm" onClick={onDone}>Cancel</button>}
        <span className="small muted">Plain text · be constructive</span>
      </div>
    </form>
  );
}

function VoteButton({ id, votes, voted, mine, allowed }: { id: string; votes: number; voted: boolean; mine: boolean; allowed: boolean }) {
  const router = useRouter();
  const [state, setState] = useState({ votes, voted });
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={`vote ${state.voted ? "on" : ""}`}
      aria-pressed={state.voted}
      disabled={busy || mine}
      title={mine ? "You cannot vote on your own post" : allowed ? "Upvote as useful" : "Sign in to vote"}
      onClick={async () => {
        if (!allowed) return router.push("/login");
        setBusy(true);
        try {
          const r = await api<{ voted: boolean; votes: number }>(`/api/comments/${id}/vote`, { method: "POST" });
          setState({ votes: r.votes, voted: r.voted });
        } catch {} finally { setBusy(false); }
      }}
    >
      ▲ {state.votes}
    </button>
  );
}

function CommentView({ n, ctx, depth }: { n: Node; ctx: Ctx; depth: number }) {
  const [replying, setReplying] = useState(false);
  const label = n.kind === "question" ? "Question" : n.kind === "answer" ? "Answer" : "Follow-up";
  const replyLabel = n.kind === "question" ? "Answer" : "Reply";
  return (
    <div className="comment" id={`c-${n.id}`}>
      <div className="who">
        <Avatar name={n.author.name} src={n.author.avatarUrl} />
        <span>
          <Link href={`/members/${n.author.slug}`}><b>{n.author.name}</b></Link>{" "}
          {n.author.isMember && <VerifiedTick size={14} />}
          <span className="muted small"> · {fmtDate(n.createdAt)}</span>
        </span>
        <span className="kind-tag" style={{ marginLeft: "auto" }}>{label}</span>
      </div>
      {n.status === "hidden" ? <p className="body muted"><em>This comment was hidden by a moderator.</em></p> : <p className="body">{n.body}</p>}
      <div className="acts">
        <VoteButton id={n.id} votes={n.votes} voted={n.voted} mine={n.mine} allowed={ctx.canParticipate} />
        {depth < 4 && n.status === "visible" && (ctx.canParticipate ? <button type="button" onClick={() => setReplying((r) => !r)}>{replyLabel}</button> : <Link href="/login" style={{ fontWeight: 600 }}>{replyLabel}</Link>)}
        {!n.mine && n.status === "visible" && <ReportButton type="comment" id={n.id} signedIn={ctx.canReport} small />}
        {n.mine && <Act url={`/api/comments/${n.id}`} method="DELETE" confirm="Delete your comment?" className="linkish">Delete</Act>}
        {ctx.canModerate && (
          <>
            {n.status === "visible" ? <Act url={`/api/admin/comments/${n.id}/moderate`} body={{ action: "hide" }} promptReason="Reason for hiding:" className="linkish">Hide</Act> : <Act url={`/api/admin/comments/${n.id}/moderate`} body={{ action: "restore" }} className="linkish">Restore</Act>}
            <Act url={`/api/admin/comments/${n.id}/moderate`} body={{ action: "remove" }} promptReason="Reason for removing:" className="linkish">Remove</Act>
          </>
        )}
      </div>
      {replying && <div style={{ marginTop: 10 }}><Composer postId={ctx.postId} parentId={n.id} label={replyLabel} placeholder={n.kind === "question" ? "Write your answer…" : "Write a reply or follow-up question…"} onDone={() => setReplying(false)} autoFocus /></div>}
      {n.replies.length > 0 && (
        <div className="thread">
          {n.replies.map((r) => <CommentView key={r.id} n={r} ctx={ctx} depth={depth + 1} />)}
        </div>
      )}
    </div>
  );
}

export function Discussion({ postId, nodes, canParticipate, canReport, canModerate, signedIn, verified, postHref }: { postId: string; nodes: Node[]; canParticipate: boolean; canReport: boolean; canModerate: boolean; signedIn: boolean; verified: boolean; postHref: string }) {
  const ctx: Ctx = { postId, canParticipate, canReport, canModerate };
  return (
    <div>
      {canParticipate ? (
        <Composer postId={postId} label="Ask a question" placeholder="Ask the author a question, or start a discussion…" />
      ) : (
        <div className="alert info">
          {!signedIn ? (<><Link href={`/login?next=${encodeURIComponent(postHref)}`} className="link">Sign in</Link> or <Link href="/register" className="link">create an account</Link> to ask questions, reply and vote. Reading is open to everyone.</>) : !verified ? "Verify your email address to take part in the discussion." : "Your account cannot post right now."}
        </div>
      )}
      <div style={{ marginTop: 20 }}>
        {nodes.length === 0 ? <p className="muted">No questions yet. Be the first to ask.</p> : nodes.map((n) => <CommentView key={n.id} n={n} ctx={ctx} depth={0} />)}
      </div>
    </div>
  );
}
