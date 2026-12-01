import type { Icon } from "@phosphor-icons/react";
import {
  CalendarStar, Camera, Code, Confetti, DiscordLogo, FigmaLogo, GithubLogo, InstagramLogo, LinkedinLogo, Megaphone,
  Microphone, NotionLogo, OpenAiLogo, PresentationChart, Ticket, Trophy, WhatsappLogo, XLogo, YoutubeLogo,
} from "@phosphor-icons/react";
import { BRAND } from "./brand-paths";

// color: the brand's own colour; marks without one (white logos, event formats) use the site's ink or red.
type Mark = { label: string; color?: string } & ({ path: string } | { Icon: Icon });
const b = (label: keyof typeof BRAND, color?: string): Mark => ({ label, color, path: BRAND[label] });
const p = (label: string, Icon: Icon, color?: string): Mark => ({ label, color, Icon });
const RED = "var(--accent)";

// What each division works with. Picked by a keyword in the division's slug or name; anything else gets none.
const SETS: [RegExp, Mark[], Mark[]][] = [
  [/tech|dev|engineer|code/i,
    [b("React", "#61DAFB"), b("Next.js"), b("Supabase", "#3ECF8E"), b("TypeScript", "#3178C6"), b("Node.js", "#5FA04E"), b("PostgreSQL", "#699ECA"), b("Docker", "#2496ED")],
    [b("Python", "#FFD43B"), b("PyTorch", "#EE4C2C"), b("TensorFlow", "#FF6F00"), b("Hugging Face", "#FFD21E"), p("OpenAI", OpenAiLogo), p("GitHub", GithubLogo), b("Git", "#F05032")]],
  [/event/i,
    [p("Hackathons", Code, RED), p("Talks", Microphone), p("Workshops", PresentationChart, RED), p("Prizes", Trophy, "#F5B83D"), b("Devpost"), p("Passes", Ticket, RED)],
    [p("Meetups", CalendarStar, RED), p("Socials", Confetti, "#F5B83D"), b("Google Meet", "#00AC47"), p("Discord", DiscordLogo, "#5865F2"), p("Photos", Camera), p("Demo days", Megaphone, RED)]],
  [/outreach|market|media|social|design|pr\b/i,
    [p("Instagram", InstagramLogo, "#E4405F"), p("LinkedIn", LinkedinLogo, "#2E8BFF"), p("X", XLogo), p("YouTube", YoutubeLogo, "#FF3B30"), p("WhatsApp", WhatsappLogo, "#25D366"), p("Announcements", Megaphone, RED)],
    [p("Figma", FigmaLogo, "#F24E1E"), b("Canva", "#00C4CC"), p("Notion", NotionLogo), p("Discord", DiscordLogo, "#5865F2"), p("Photos", Camera), p("Posters", PresentationChart, RED)]],
];

const Tile = ({ m }: { m: Mark }) => (
  <li style={m.color ? { ["--c" as string]: m.color } : undefined}>
    <span className="dlg-ico">
      {"path" in m
        ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d={m.path} fill="currentColor" /></svg>
        : <m.Icon weight="fill" aria-hidden="true" />}
    </span>
    {m.label}
  </li>
);

const Row = ({ marks, rev }: { marks: Mark[]; rev?: boolean }) => (
  // Two copies side by side; the strip slides by one copy's width, so the loop has no seam.
  <ul className={`dlg-row${rev ? " rev" : ""}`}>
    {[...marks, ...marks].map((m, k) => <Tile key={k} m={m} />)}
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
