import { ImageResponse } from "next/og";

export const alt = "CORTEX — AI-Focused Society. Beyond the obvious.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "62px 72px", color: "#f2f2f3", background: "linear-gradient(125deg, #090909 0%, #111113 66%, #1b090d 100%)", fontFamily: "Arial, sans-serif", position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, opacity: .2, backgroundImage: "linear-gradient(rgba(255,255,255,.16) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.16) 1px, transparent 1px)", backgroundSize: "56px 56px" }} />
      <div style={{ position: "absolute", right: 80, top: 66, width: 390, height: 390, border: "1px solid rgba(214,0,47,.55)", borderRadius: 240, boxShadow: "0 0 0 34px rgba(214,0,47,.07), 0 0 0 82px rgba(214,0,47,.05)" }} />
      <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 25, fontWeight: 700, letterSpacing: 7, position: "relative" }}><span style={{ color: "#ff355d", fontSize: 34 }}>C</span><span>CORTEX</span><span style={{ color: "#9a9aa3", fontSize: 15, letterSpacing: 4 }}>AI-FOCUSED SOCIETY</span></div>
      <div style={{ display: "flex", flexDirection: "column", position: "relative", maxWidth: 850 }}><span style={{ color: "#ff355d", fontSize: 17, letterSpacing: 6, marginBottom: 20 }}>DCE · GURUGRAM UNIVERSITY</span><span style={{ fontSize: 74, lineHeight: 1.03, fontWeight: 800, letterSpacing: -3 }}>Beyond the</span><span style={{ fontSize: 82, lineHeight: 1.03, fontWeight: 800, color: "#ff355d", letterSpacing: -3 }}>obvious.</span><span style={{ fontSize: 22, color: "#b9b9c0", marginTop: 22 }}>Artificial intelligence · Machine learning · Research</span></div>
      <div style={{ position: "relative", display: "flex", justifyContent: "space-between", borderTop: "1px solid rgba(255,255,255,.2)", paddingTop: 19, color: "#b9b9c0", fontSize: 15, letterSpacing: 3 }}><span>THINK / EXPLORE / BUILD</span><span>cortex-club-website.vercel.app</span></div>
    </div>,
    { ...size },
  );
}
