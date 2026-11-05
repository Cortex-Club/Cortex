"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Renders the robot artwork as a "3D photo": each pixel is shifted by its depth (public/robot/robot-depth.png,
 * white = near), so the shoulder, head and background move by different amounts. Scrolling turns the robot and
 * slowly pushes in; the mouse adds a small tilt. Draws only while something is moving and the hero is on screen.
 *
 * The static <Image> underneath stays as the fallback: without WebGL2, with reduced motion, or until the
 * textures are ready, nothing here is shown.
 */

const VERT = `attribute vec2 p; varying vec2 v;
void main() { v = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `precision highp float;
uniform sampler2D uImg; uniform sampler2D uDepth;
uniform vec2 uCover;   // visible share of the square artwork (object-fit: cover)
uniform vec2 uOffset;  // parallax strength in texture space
uniform float uZoom;
varying vec2 v;
const float FOCUS = .52; // the helmet sits on this plane and barely moves
void main() {
  vec2 uv = .5 + (v - .5) * uCover / uZoom;
  // Find the source pixel whose depth-shifted position lands here (a few refinement steps keep edges clean).
  float d = texture2D(uDepth, uv).r;
  for (int i = 0; i < 4; i++) d = texture2D(uDepth, uv - uOffset * (d - FOCUS)).r;
  gl_FragColor = texture2D(uImg, clamp(uv - uOffset * (d - FOCUS), .001, .999));
}`;

const theme = () => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
const loadImage = async (src: string) => { const img = new Image(); img.src = src; await img.decode(); return img; };

export function RobotDepth() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
    if (!gl) return;

    let disposed = false;
    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(prog, 0, "p");
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = (name: string) => gl.getUniformLocation(prog, name);
    gl.uniform1i(u("uImg"), 0);
    gl.uniform1i(u("uDepth"), 1);

    const upload = (unit: number, img: HTMLImageElement, mipmaps: boolean, tex = gl.createTexture()!) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, mipmaps ? gl.RGBA : gl.LUMINANCE, mipmaps ? gl.RGBA : gl.LUMINANCE, gl.UNSIGNED_BYTE, img);
      if (mipmaps) gl.generateMipmap(gl.TEXTURE_2D);
      return tex;
    };

    // Size the canvas to the element at device resolution (capped at 2x) and fit the square art like object-fit: cover.
    let hd = false;
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
      const m = Math.max(width, height) || 1;
      gl.uniform2f(u("uCover"), width / m, height / m);
      // The 3548px (4x) artwork only where the canvas is big enough to show it; 1774px elsewhere.
      hd = Math.max(canvas.width, canvas.height) > 2400 && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096;
      dirty = true;
      schedule();
    };

    // Motion: targets come from scroll and pointer; current values ease toward them each frame.
    const target = { x: 0, y: 0, zoom: 1 };
    const cur = { x: 0, y: 0, zoom: 1 };
    const pointer = { x: 0, y: 0 };
    const updateTarget = () => {
      const p = Math.min(1.25, Math.max(0, window.scrollY / window.innerHeight));
      target.x = -0.022 + p * 0.06 + pointer.x * 0.014;
      target.y = p * 0.026 + pointer.y * 0.01;
      target.zoom = 1 + p * 0.07;
      schedule();
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      updateTarget();
    };

    let raf = 0;
    let last = 0;
    let visible = true;
    let dirty = true;
    let hasImage = false;
    const frame = (now: number) => {
      raf = 0;
      if (disposed || !hasImage) return;
      const k = 1 - Math.exp(-(Math.min(64, now - (last || now)) / 1000) * 7);
      last = now;
      let moving = false;
      for (const key of ["x", "y", "zoom"] as const) {
        const delta = target[key] - cur[key];
        if (Math.abs(delta) > 1e-5) { cur[key] += delta * k; moving = true; } else cur[key] = target[key];
      }
      if (moving || dirty) {
        gl.uniform2f(u("uOffset"), cur.x, cur.y);
        gl.uniform1f(u("uZoom"), cur.zoom);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        dirty = false;
      }
      if (moving) schedule(); else last = 0;
    };
    const schedule = () => { if (!raf && visible && !disposed) raf = requestAnimationFrame(frame); };

    // Textures: depth once, artwork per theme (re-uploaded when the theme toggles).
    let imgTex: WebGLTexture | null = null;
    let loaded = "";
    const loadArt = async () => {
      const key = `${theme()}-${hd ? "hd" : "sd"}`;
      if (key === loaded) return;
      loaded = key;
      const img = await loadImage(hd ? `/robot/robot-${theme()}.webp` : `/robot/robot-${theme()}-1774.webp`);
      if (disposed || key !== loaded) return;
      imgTex = upload(0, img, true, imgTex ?? undefined);
      hasImage = true;
      dirty = true;
      schedule();
      setReady(true);
    };

    const ro = new ResizeObserver(() => { resize(); void loadArt(); });
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) { dirty = true; schedule(); } });
    const mo = new MutationObserver(() => void loadArt());
    let depthTex: WebGLTexture | null = null;

    void loadImage("/robot/robot-depth.png").then((depth) => {
      if (disposed) return;
      depthTex = upload(1, depth, false);
      resize();
      updateTarget();
      void loadArt();
      ro.observe(canvas);
      io.observe(canvas);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      window.addEventListener("scroll", updateTarget, { passive: true });
      window.addEventListener("pointermove", onPointer, { passive: true });
    }).catch(() => {});

    const onLost = (e: Event) => { e.preventDefault(); setReady(false); disposed = true; };
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      window.removeEventListener("scroll", updateTarget);
      window.removeEventListener("pointermove", onPointer);
      canvas.removeEventListener("webglcontextlost", onLost);
      if (imgTex) gl.deleteTexture(imgTex);
      if (depthTex) gl.deleteTexture(depthTex);
      gl.deleteProgram(prog);
      // No loseContext(): a lost context can't be revived if the effect re-runs on the same canvas.
    };
  }, []);

  return <canvas ref={ref} className={`robot-depth${ready ? " is-ready" : ""}`} aria-hidden="true" />;
}
