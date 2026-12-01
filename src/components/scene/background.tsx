"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ScrollTrigger } from "../motion/gsap";

/**
 * The living backdrop behind every page: one full-screen shader whose layers sections can dial up or down through
 * `data-scene="…"`: red "ink" (domain-warped noise), how much it churns, and a field of falling star particles.
 * Scrolling moves both (ink drifts, stars parallax), and crossing into a section eases the mix to its preset.
 */

// [ink, warp, unused (was the grid floor), nodes]. Stars kept faint everywhere; the red ink is strongest in the hero.
const SCENES = {
  hero: [1.0, 0.9, 0.0, 0.1],
  tagline: [0.35, 1.5, 0.0, 0.15],
  about: [0.4, 0.6, 0.0, 0.15],
  divisions: [0.22, 0.4, 1.0, 0.1],
  events: [0.5, 0.8, 0.45, 0.1],
  team: [0.3, 0.5, 0.0, 0.15],
  explore: [0.35, 0.7, 0.3, 0.15],
  join: [0.9, 1.2, 0.6, 0.1],
  page: [0.25, 0.6, 0.35, 0.1],
  quiet: [0.12, 0.35, 0.12, 0.08],
  app: [0.95, 0.85, 0.0, 0.2], // dashboard and admin: red smoke rising from the bottom-right corner behind the glass (uCorner), particles
} as const satisfies Record<string, readonly [number, number, number, number]>;
export type SceneName = keyof typeof SCENES;

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const FRAG = /* glsl */ `
precision highp float;
uniform float uTime; uniform float uScroll; uniform float uDark; uniform float uDpr; uniform float uCorner;
uniform vec2 uRes; uniform vec2 uMouse; uniform vec4 uTone;
varying vec2 vUv;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0., a = .5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = m * p; a *= .5; }
  return v;
}

void main() {
  vec2 p = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
  float t = uTime * .045;
  float s = uScroll;

  // Layers whose weight is zero are skipped (a uniform branch).
  // Ink: warped flow that drifts up the screen as the page scrolls; the cursor nudges it.
  float ink = 0.;
  // Dashboard and admin (uCorner): the red only rises out of the bottom-right corner and fades well before the middle,
  // so the costly noise is skipped wherever that mask is zero.
  vec2 corner = vec2(.5 * uRes.x / uRes.y, -.5);
  float cornerMask = mix(1., 1. - smoothstep(.15, 1.7, length(p - corner)), uCorner);
  if (uTone.x > .002 && cornerMask > .001) {
    vec2 q = p * 1.35 + vec2(0., s * .32) + uMouse * .12;
    vec2 w = vec2(fbm(q + t), fbm(q + vec2(5.2, 1.3) - t * .8));
    ink = smoothstep(mix(.42, .28, uCorner), .96, fbm(q + uTone.y * 2.4 * w + vec2(t * .5, 0.)));
    ink *= cornerMask;
  }

  // Falling stars: a sparse jittered lattice in two parallax layers. Each column drifts down at its own pace, so
  // the stars fall out of step like a slow star shower; the near layer falls faster than the far one.
  float nodes = 0.;
  if (uTone.w > .002) for (int l = 0; l < 2; l++) {
    float k = l == 0 ? 7. : 12.;
    // Dashboard and admin (uCorner): the stars stay put, neither falling nor moving with scroll. A hard switch, not
    // the eased value: easing a speed that multiplies the running time would send every star racing mid-transition.
    float still = step(.5, uCorner);
    vec2 c = p * k + vec2(0., s * (l == 0 ? 1.1 : .55) * (1. - still));
    float col = floor(c.x);
    c.y += uTime * (l == 0 ? .16 : .09) * (.6 + .8 * hash(vec2(col, 9.7 + float(l)))) * (1. - still);
    vec2 id = floor(c); vec2 f = fract(c) - .5;
    vec2 o = (vec2(hash(id), hash(id + 7.1)) - .5) * .6;
    float on = step(.68, hash(id + 3.3));
    float tw = sin(uTime * (1.2 + hash(id) * 2.) + hash(id + 1.7) * 6.283);
    tw = .85 + .15 * tw;                                      // a gentle shimmer, not a blink
    float d = length(f - o);
    // A crisp round dot with a one-pixel edge, sized in real pixels so it stays sharp at any screen density.
    float dpx = d * uRes.y / k;
    float r = (l == 0 ? 2.1 : 1.4) * uDpr;
    float crisp = 1. - smoothstep(r - .7 * uDpr, r + .7 * uDpr, dpx);
    nodes += on * tw * crisp * (l == 0 ? 1. : .55);
  }

  vec3 bg = mix(vec3(.933, .929, .914), vec3(.035, .035, .04), uDark);
  vec3 fg = mix(vec3(.07, .07, .075), vec3(.93, .92, .9), uDark);
  vec3 red = mix(vec3(.82, .1, .2), vec3(.94, .17, .28), uDark);

  vec3 col = bg;
  // Quiet: the red ink is a faint stain on near-black, not a glow.
  // Dashboard and admin (uCorner): a brighter red, since the frosted glass over it takes most of it away.
  col = mix(col, mix(bg, red, mix(mix(.2, .34, uDark), .72, uCorner)), clamp(ink * uTone.x, 0., 1.) * mix(mix(.45, .5, uDark), .85, uCorner));
  col = mix(col, mix(fg, red, .2), clamp(nodes * uTone.w, 0., 1.) * .45);
  col *= 1. - mix(.12, .45, uDark) * smoothstep(.35, 1.25, length(p));
  // Dither: a dark gradient quantised to 8 bits shows as rings around the vignette; half a step of noise hides them.
  col += (hash(gl_FragCoord.xy) - .5) / 255.;
  gl_FragColor = vec4(col, 1.);
}`;

function Shader({ app }: { app: boolean }) {
  const path = usePathname();
  const { size, gl } = useThree();
  const dpr = useThree((st) => st.viewport.dpr);
  const appMode = useRef(app);
  appMode.current = app;
  const target = useRef<number[]>([...SCENES.page]);
  const dark = useRef(1);
  const mouse = useRef(new THREE.Vector2());

  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uDark: { value: 1 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uMouse: { value: new THREE.Vector2() },
    uTone: { value: new THREE.Vector4(...SCENES.page) },
    uDpr: { value: 1 },
    uCorner: { value: app ? 1 : 0 },
  }), []);
  // Built here (not as a JSX <shaderMaterial>) so the material holds this exact uniforms object: React props
  // gave it a copy, which froze time, scroll and the theme at their first values.
  const material = useMemo(() => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, depthWrite: false, depthTest: false }), [uniforms]);
  useEffect(() => () => material.dispose(), [material]);

  useEffect(() => {
    uniforms.uRes.value.set(size.width * dpr, size.height * dpr);
    uniforms.uDpr.value = dpr;
  }, [size, dpr, uniforms]);

  // Theme: read data-theme and ease between the two palettes.
  useEffect(() => {
    const read = () => { dark.current = document.documentElement.dataset.theme === "light" ? 0 : 1; };
    read();
    uniforms.uDark.value = dark.current;
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const onMove = (e: PointerEvent) => mouse.current.set((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1));
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => { mo.disconnect(); window.removeEventListener("pointermove", onMove); };
  }, [uniforms]);

  // Section presets: whichever [data-scene] element crosses the middle of the screen sets the mix.
  useEffect(() => {
    let triggers: ScrollTrigger[] = [];
    const setup = () => {
      triggers.forEach((t) => t.kill());
      triggers = [];
      // Dashboard and admin: a fainter red wash.
      if (appMode.current) { target.current = [...SCENES.app]; return; }
      const els = Array.from(document.querySelectorAll<HTMLElement>("[data-scene]")).filter((el) => !el.parentElement?.closest("[data-scene]"));
      const first = els[0]?.dataset.scene as SceneName | undefined;
      target.current = [...SCENES[first && first in SCENES ? first : "page"]];
      triggers = els.map((el) => ScrollTrigger.create({
        trigger: el,
        start: "top 55%",
        end: "bottom 55%",
        onToggle: (self) => {
          const name = el.dataset.scene as SceneName;
          if (self.isActive && name in SCENES) target.current = [...SCENES[name]];
        },
      }));
    };
    const id = window.setTimeout(setup, 60);
    return () => { window.clearTimeout(id); triggers.forEach((t) => t.kill()); };
  }, [path, app]);

  useFrame((_, delta) => {
    const k = 1 - Math.exp(-delta * 2.2);
    uniforms.uTime.value += delta;
    uniforms.uScroll.value += (window.scrollY / window.innerHeight - uniforms.uScroll.value) * (1 - Math.exp(-delta * 8));
    uniforms.uDark.value += (dark.current - uniforms.uDark.value) * (1 - Math.exp(-delta * 4));
    uniforms.uMouse.value.lerp(mouse.current, 1 - Math.exp(-delta * 1.5));
    uniforms.uCorner.value += ((appMode.current ? 1 : 0) - uniforms.uCorner.value) * k;
    const tone = uniforms.uTone.value;
    tone.x += (target.current[0] - tone.x) * k;
    tone.y += (target.current[1] - tone.y) * k;
    tone.z += (target.current[2] - tone.z) * k;
    tone.w += (target.current[3] - tone.w) * k;
  });

  return (
    <mesh frustumCulled={false} material={material}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}

export default function Background() {
  const path = usePathname();
  // Dashboard and admin pages (inside AppShell) use the fainter "app" preset.
  const [app, setApp] = useState(false);
  useEffect(() => { setApp(!!document.querySelector(".app-shell")); }, [path]);
  return (
    <div className="scene-bg" aria-hidden="true">
      {/* 1x: the full-screen shader is too heavy at 2x (about a third of the frame rate while scrolling). The star
          dots are sized in real pixels, so they stay crisp anyway. */}
      <Canvas dpr={1} gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }} camera={{ position: [0, 0, 1] }}>
        <Shader app={app} />
      </Canvas>
    </div>
  );
}
