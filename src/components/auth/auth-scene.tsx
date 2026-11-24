"use client";

import type { ReactNode } from "react";
import GradientASCII from "../ui/gradient-ascii";
import { DARK, LIGHT, useCanvasTheme } from "../site/use-site-theme";

/** Sign-in, sign-up and recovery pages: the hero's red ASCII light rising behind a glass card. */
export function AuthScene({ children }: { children: ReactNode }) {
  const { light, font } = useCanvasTheme();
  return (
    <section className="auth-scene">
      <div className="auth-field" aria-hidden="true">
        <GradientASCII
          shape="rise"
          colors={light ? LIGHT : DARK}
          lightMode={light}
          fontFamily={font}
          characters=" .:-=+*x#%@"
          cellSize={16}
          density={0.85}
          scale={1.6}
          glow={0.7}
          flow={0.6}
          speed={0.8}
          gradientOpacity={0.9}
          grain={0.06}
        />
      </div>
      <div className="auth-wrap">
        <div className="card auth-card">
          {children}
        </div>
      </div>
    </section>
  );
}
