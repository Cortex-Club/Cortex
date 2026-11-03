"use client";

import {
  useRef,
  useState,
  useEffect,
  Suspense,
  type CSSProperties,
  type MutableRefObject,
} from "react";
import { Canvas } from "@react-three/fiber";
import { Preload } from "@react-three/drei";
import { HeroAtmosphere, RobotMesh, DissolveParticles, AmbientParticles } from "./scene-objects";

/**
 * RobotHero3D – depth-aware robot artwork composed with a procedural,
 * scroll-driven atmosphere. The scene has no pointer-driven motion.
 */
export function RobotHero3D({ className = "", scrollProgress }: { className?: string; scrollProgress?: MutableRefObject<number> }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const idleProgress = useRef(0);
  const [dissolve, setDissolve] = useState(0);
  const [isDark, setIsDark] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  // Detect theme
  useEffect(() => {
    const check = () => {
      setIsDark(document.documentElement.getAttribute("data-theme") === "dark");
    };
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => obs.disconnect();
  }, []);

  // Detect reduced motion
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Intersection observer for lazy loading
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { rootMargin: "200px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Scroll-triggered dissolve effect
  useEffect(() => {
    if (reducedMotion || scrollProgress) return;

    const onScroll = () => {
      const hero = containerRef.current?.closest<HTMLElement>(".hero");
      if (!hero) return;
      const rect = hero.getBoundingClientRect();
      const heroBottom = rect.bottom;
      const heroHeight = rect.height;
      const viewportHeight = window.innerHeight;

      // Start dissolving when hero is scrolling out (bottom half leaving viewport)
      const scrollProgress = Math.max(
        0,
        Math.min(1, 1 - heroBottom / heroHeight)
      );

      // Only trigger dissolve in the last 40% of scroll
      const dissolveProgress = Math.max(0, (scrollProgress - 0.6) / 0.4);
      setDissolve(dissolveProgress);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [reducedMotion, scrollProgress]);

  // Reduced motion: just show the static fallback
  if (reducedMotion) {
    return <RobotFallback className={className} isDark={isDark} />;
  }

  const canvasStyle: CSSProperties = {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    pointerEvents: "none",
  };

  return (
    <div
      ref={containerRef}
      className={`robot-3d ${className}`}
      aria-hidden="true"
      style={{
        position: "absolute",
        zIndex: 0,
        right: "2%",
        top: "3%",
        bottom: 0,
        width: "min(50%, 640px)",
        opacity: "var(--robot-opacity, 0.9)",
      }}
    >
      {isVisible && (
        <Canvas
          style={canvasStyle}
          camera={{ position: [0, 0, 1], fov: 50 }}
          dpr={[1, Math.min(window.devicePixelRatio, window.innerWidth < 700 ? 1.25 : 1.75)]}
          gl={{
            alpha: true,
            antialias: true,
            powerPreference: "high-performance",
          }}
          frameloop="always"
        >
          <Suspense fallback={null}>
            <HeroAtmosphere scrollProgress={scrollProgress ?? idleProgress} isDark={isDark} />
            <RobotMesh scrollProgress={scrollProgress ?? idleProgress} dissolve={dissolve} isDark={isDark} />
            <AmbientParticles />
            {!scrollProgress && <DissolveParticles dissolve={dissolve} />}
            <Preload all />
          </Suspense>
        </Canvas>
      )}
    </div>
  );
}

/** Static fallback for reduced-motion or SSR. Uses the existing PNG. */
function RobotFallback({
  className,
  isDark,
}: {
  className: string;
  isDark: boolean;
}) {
  return (
    <div
      className={`robot ${className}`}
      aria-hidden="true"
      style={{ position: "absolute", zIndex: 0 }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="robot-art"
        src={isDark ? "/cortex-robot-dark.png" : "/cortex-robot-light.png"}
        alt=""
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: "center",
        }}
        loading="eager"
      />
      <span className="robot-eye-glow" />
    </div>
  );
}
