import type { Icon } from "@phosphor-icons/react";
import {
  CalendarStar, Camera, Code, Confetti, DiscordLogo, FigmaLogo, GithubLogo, InstagramLogo, LinkedinLogo, Megaphone,
  Microphone, NotionLogo, OpenAiLogo, PresentationChart, Ticket, Trophy, WhatsappLogo, XLogo, YoutubeLogo,
} from "@phosphor-icons/react";
import { BRAND } from "./brand-paths";

type Mark = { label: string } & ({ path: string } | { Icon: Icon });
const b = (label: keyof typeof BRAND): Mark => ({ label, path: BRAND[label] });
const p = (label: string, Icon: Icon): Mark => ({ label, Icon });

// What each division works with. Picked by a keyword in the division's slug or name; anything else gets none.
const SETS: [RegExp, Mark[], Mark[]][] = [
  [/tech|dev|engineer|code/i,
    [b("React"), b("Next.js"), b("Supabase"), b("TypeScript"), b("Node.js"), b("PostgreSQL"), b("Docker")],
    [b("Python"), b("PyTorch"), b("TensorFlow"), b("Hugging Face"), p("OpenAI", OpenAiLogo), p("GitHub", GithubLogo), b("Git")]],
  [/event/i,
    [p("Hackathons", Code), p("Talks", Microphone), p("Workshops", PresentationChart), p("Prizes", Trophy), b("Devpost"), p("Passes", Ticket)],
    [p("Meetups", CalendarStar), p("Socials", Confetti), b("Google Meet"), p("Discord", DiscordLogo), p("Photos", Camera), p("Demo days", Megaphone)]],
  [/outreach|market|media|social|design|pr\b/i,
    [p("Instagram", InstagramLogo), p("LinkedIn", LinkedinLogo), p("X", XLogo), p("YouTube", YoutubeLogo), p("WhatsApp", WhatsappLogo), p("Announcements", Megaphone)],
    [p("Figma", FigmaLogo), b("Canva"), p("Notion", NotionLogo), p("Discord", DiscordLogo), p("Photos", Camera), p("Posters", PresentationChart)]],
];

const Tile = ({ m }: { m: Mark }) => (
  <li title={m.label}>
    {"path" in m
      ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d={m.path} fill="currentColor" /></svg>
      : <m.Icon weight="fill" aria-hidden="true" />}
  </li>
);

const Row = ({ marks, rev }: { marks: Mark[]; rev?: boolean }) => (
  // Four copies: the strip slides by half its length (two copies, wider than any card), so the loop has no seam or gap.
  <ul className={`dlg-row${rev ? " rev" : ""}`}>
    {[...marks, ...marks, ...marks, ...marks].map((m, k) => <Tile key={k} m={m} />)}
  </ul>
);

/** Two slow, opposite-running strips of the tools and formats a division works with. */
export function DivisionLogos({ slug, name }: { slug: string; name: string }) {
  const set = SETS.find(([re]) => re.test(slug) || re.test(name));
  if (!set) return null;
  const [, a, c] = set;
  return (
    <div className="dlg" role="img" aria-label={`Works with: ${[...a, ...c].map((m) => m.label).join(", ")}`}>
      <Row marks={a} />
      <Row marks={c} rev />
    </div>
  );
}
