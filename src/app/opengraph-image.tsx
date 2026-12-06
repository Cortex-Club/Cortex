import { ImageResponse } from "next/og";
import { MAZE_C } from "@/components/brand/maze-path";
import { appUrl } from "@/lib/utils";

// The real maze C at its own aspect ratio (not a text "C" or a stand-in ring).
const Mark = ({ height, style }: { height: number; style?: React.CSSProperties }) => (
  <svg width={(height * MAZE_C.w) / MAZE_C.h} height={height} viewBox={`0 0 ${MAZE_C.w} ${MAZE_C.h}`} style={style}>
    <path fill="#ef2b47" fillRule="evenodd" d={MAZE_C.d} />
  </svg>
);

export const alt = "CORTEX, the AI Society of Dronacharya College of Engineering. Beyond the obvious.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "62px 72px", color: "#f2f2f3", background: "linear-gradient(125deg, #090909 0%, #111113 66%, #1b090d 100%)", fontFamily: "Arial, sans-serif", position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, opacity: .2, backgroundImage: "linear-gradient(rgba(255,255,255,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.16) 1px, transparent 1px)", backgroundSize: "56px 56px" }} />
      <Mark height={390} style={{ position: "absolute", right: 80, top: 120 }} />
      <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 25, fontWeight: 700, letterSpacing: 7, position: "relative" }}><Mark height={34} /><span>CORTEX</span><span style={{ color: "#9a9aa3", fontSize: 15, letterSpacing: 4 }}>AI-FOCUSED SOCIETY</span></div>
      <div style={{ display: "flex", flexDirection: "column", position: "relative", maxWidth: 850 }}><span style={{ color: "#ff355d", fontSize: 17, letterSpacing: 6, marginBottom: 20 }}>DCE · GURUGRAM UNIVERSITY</span><span style={{ fontSize: 74, lineHeight: 1.03, fontWeight: 800, letterSpacing: -3 }}>Beyond the</span><span style={{ fontSize: 82, lineHeight: 1.03, fontWeight: 800, color: "#ff355d", letterSpacing: -3 }}>obvious.</span><span style={{ fontSize: 22, color: "#b9b9c0", marginTop: 22 }}>Artificial intelligence · Machine learning · Research</span></div>
      <div style={{ position: "relative", display: "flex", justifyContent: "space-between", borderTop: "1px solid rgba(255,255,255,.2)", paddingTop: 19, color: "#b9b9c0", fontSize: 15, letterSpacing: 3 }}><span>THINK / EXPLORE / BUILD</span><span>{new URL(appUrl()).host.replace(/^www\./, "")}</span></div>
    </div>,
    { ...size },
  );
}
