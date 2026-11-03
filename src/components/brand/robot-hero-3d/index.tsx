"use client";

import {
  useRef,
  useState,
  useEffect,
  useCallback,
  Suspense,
  type CSSProperties,
  type MutableRefObject,
} from "react";
import { Canvas } from "@react-three/fiber";
import { Preload } from "@react-three/drei";
import { RobotMesh, DissolveParticles, AmbientParticles } from "./scene-objects";

/**
 * RobotHero3D – Depth-aware 2.5D robot with interactive parallax,
 * ambient particles and scroll-triggered dissolve/reconstruction.
 */
export function RobotHero3D({ className = "", scrollProgress }: { className?: string; scrollProgress?: MutableRefObject<number> }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mouse = useRef({ x: 0, y: 0 });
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

  // Mouse tracking within the hero section
  useEffect(() => {
    if (reducedMotion || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const hero = containerRef.current?.closest<HTMLElement>(".hero");

    const onMove = (e: PointerEvent) => {
      const rect = hero?.getBoundingClientRect() ?? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      mouse.current.x =
        ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.current.y =
        -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    };
    const onLeave = () => {
      mouse.current.x = 0;
      mouse.current.y = 0;
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("blur", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("blur", onLeave);
    };
  }, [reducedMotion]);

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
            <RobotMesh mouse={mouse} scrollProgress={scrollProgress ?? idleProgress} dissolve={dissolve} isDark={isDark} />
            <AmbientParticles mouse={mouse} />
            {!scrollProgress && <DissolveParticles mouse={mouse} dissolve={dissolve} />}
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
