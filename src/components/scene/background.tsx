"use client";

import { useEffect, useMemo, useRef } from "react";
import { usePathname } from "next/navigation";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ScrollTrigger } from "../motion/gsap";

/**
 * The living backdrop behind every page: one full-screen shader with four layers that sections can dial up
 * or down through `data-scene="…"`. Red "ink" (domain-warped noise), how much it churns, a perspective grid
 * floor, and a field of neural nodes. Scrolling moves all of it (ink drifts, the grid runs toward you,
 * nodes parallax), and crossing into a section eases the mix to that section's preset.
 */

// [ink, warp, grid, nodes]
export const SCENES = {
  hero: [1.0, 0.9, 0.0, 0.25],
  tagline: [0.35, 1.5, 0.0, 0.7],
  about: [0.45, 0.6, 0.0, 0.95],
  divisions: [0.22, 0.4, 1.0, 0.3],
  events: [0.65, 0.8, 0.45, 0.2],
  team: [0.3, 0.5, 0.0, 0.55],
  explore: [0.45, 0.7, 0.3, 0.6],
  join: [1.15, 1.2, 0.6, 0.15],
  page: [0.42, 0.6, 0.35, 0.35],
  quiet: [0.16, 0.35, 0.12, 0.14],
} as const satisfies Record<string, readonly [number, number, number, number]>;
export type SceneName = keyof typeof SCENES;

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const FRAG = /* glsl */ `
precision highp float;
uniform float uTime; uniform float uScroll; uniform float uDark;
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

  // Ink: warped flow that drifts up the screen as the page scrolls; the cursor nudges it.
  vec2 q = p * 1.35 + vec2(0., s * .32) + uMouse * .12;
  vec2 w = vec2(fbm(q + t), fbm(q + vec2(5.2, 1.3) - t * .8));
  float ink = fbm(q + uTone.y * 2.4 * w + vec2(t * .5, 0.));
  ink = smoothstep(.42, .96, ink);

  // Grid floor: a perspective plane below the horizon that runs toward the viewer with scroll.
  float gy = -.12 - p.y;
  float grid = 0.;
  if (gy > 0.) {
    float z = .32 / gy;
    vec2 g = vec2(p.x * z * 1.4, z + s * 1.4 + uTime * .04);
    vec2 d = abs(fract(g) - .5) / fwidth(g);
    grid = (1. - min(min(d.x, d.y), 1.)) * smoothstep(0., .45, gy) * smoothstep(14., 2., z);
  }

  // Neural nodes: a sparse jittered lattice in two parallax layers that twinkles.
  float nodes = 0.;
  for (int l = 0; l < 2; l++) {
    float k = l == 0 ? 7. : 12.;
    vec2 c = p * k + vec2(0., s * (l == 0 ? 1.1 : .55));
    vec2 id = floor(c); vec2 f = fract(c) - .5;
    vec2 o = (vec2(hash(id), hash(id + 7.1)) - .5) * .6;
    float on = step(.68, hash(id + 3.3));
    float tw = .55 + .45 * sin(uTime * (1.2 + hash(id) * 2.) + hash(id + 1.7) * 6.283);
    nodes += on * tw * smoothstep(.07, .0, length(f - o)) * (l == 0 ? 1. : .55);
  }

  vec3 bg = mix(vec3(.933, .929, .914), vec3(.035, .035, .04), uDark);
  vec3 fg = mix(vec3(.07, .07, .075), vec3(.93, .92, .9), uDark);
  vec3 red = mix(vec3(.82, .1, .2), vec3(.94, .17, .28), uDark);

  vec3 col = bg;
  col = mix(col, mix(bg, red, mix(.28, .62, uDark)), clamp(ink * uTone.x, 0., 1.) * mix(.6, .75, uDark));
  col = mix(col, fg, grid * uTone.z * mix(.1, .14, uDark));
  col = mix(col, mix(fg, red, .45), clamp(nodes * uTone.w, 0., 1.) * .5);
  col *= 1. - mix(.12, .45, uDark) * smoothstep(.35, 1.25, length(p));
  gl_FragColor = vec4(col, 1.);
}`;

function Shader() {
  const path = usePathname();
  const { size, gl } = useThree();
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
  }), []);
  // Built here (not as a JSX <shaderMaterial>) so the material holds this exact uniforms object: React props
  // gave it a copy, which froze time, scroll and the theme at their first values.
  const material = useMemo(() => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, depthWrite: false, depthTest: false }), [uniforms]);
  useEffect(() => () => material.dispose(), [material]);

  useEffect(() => {
    const dpr = gl.getPixelRatio();
    uniforms.uRes.value.set(size.width * dpr, size.height * dpr);
  }, [size, gl, uniforms]);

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
  }, [path]);

  useFrame((_, delta) => {
    const k = 1 - Math.exp(-delta * 2.2);
    uniforms.uTime.value += delta;
    uniforms.uScroll.value += (window.scrollY / window.innerHeight - uniforms.uScroll.value) * (1 - Math.exp(-delta * 8));
    uniforms.uDark.value += (dark.current - uniforms.uDark.value) * (1 - Math.exp(-delta * 4));
    uniforms.uMouse.value.lerp(mouse.current, 1 - Math.exp(-delta * 1.5));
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
  return (
    <div className="scene-bg" aria-hidden="true">
      <Canvas dpr={1} gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }} camera={{ position: [0, 0, 1] }}>
        <Shader />
      </Canvas>
    </div>
  );
}
