"use client";

import { useEffect } from "react";

const INTERACTIVE = 'a[href], button:not(:disabled), input[type="button"], input[type="submit"], summary, [role="button"]';
const HOVER_SCALE = 1.03;

/** Adds pointer-only scale feedback without replacing each control's existing CSS transforms or transitions. */
export function HoverScale() {
  useEffect(() => {
    const animations = new WeakMap<HTMLElement, Animation>();
    const supportsHover = () => matchMedia("(hover: hover) and (pointer: fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const interactiveTarget = (target: EventTarget | null) => target instanceof Element ? target.closest<HTMLElement>(INTERACTIVE) : null;
    // Grow only small controls whose grown edges still fit inside the nearest clipping box (a scroll pane, tab strip,
    // card): otherwise the extra 3% is cut off and the text looks clipped. Big rows and cards have their own hover.
    const canGrow = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      if (r.width > 260 || r.height > 80) return false;
      const dx = r.width * 0.015 + 1, dy = r.height * 0.015 + 1;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).overflow === "visible") continue;
        const c = p.getBoundingClientRect();
        return r.left - dx >= c.left && r.right + dx <= c.right && r.top - dy >= c.top && r.bottom + dy <= c.bottom;
      }
      return true;
    };
    const animateScale = (element: HTMLElement, target: number, duration: number) => {
      const current = getComputedStyle(element).scale;
      animations.get(element)?.cancel();
      const from = current && current !== "none" ? current : "1";
      const animation = element.animate(
        [{ scale: from } as Keyframe, { scale: String(target) } as Keyframe],
        { duration, easing: "cubic-bezier(.2, .8, .2, 1)", fill: "forwards" },
      );
      animations.set(element, animation);
    };
    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !supportsHover()) return;
      const element = interactiveTarget(event.target);
      if (!element || element.matches(":disabled, [aria-disabled='true']")) return;
      if (event.relatedTarget instanceof Node && element.contains(event.relatedTarget)) return;
      if (canGrow(element)) animateScale(element, HOVER_SCALE, 180);
    };
    const onPointerOut = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !supportsHover()) return;
      const element = interactiveTarget(event.target);
      if (!element || (event.relatedTarget instanceof Node && element.contains(event.relatedTarget))) return;
      animateScale(element, 1, 160);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !supportsHover()) return;
      const element = interactiveTarget(event.target);
      if (element && !element.matches(":disabled, [aria-disabled='true']")) animateScale(element, 0.985, 80);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !supportsHover()) return;
      const element = interactiveTarget(event.target);
      if (element) animateScale(element, element.matches(":hover") && canGrow(element) ? HOVER_SCALE : 1, 140);
    };
    const onPointerCancel = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !supportsHover()) return;
      const element = interactiveTarget(event.target);
      if (element) animateScale(element, 1, 120);
    };

    document.addEventListener("pointerover", onPointerOver);
    document.addEventListener("pointerout", onPointerOut);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerCancel);
    return () => {
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("pointerout", onPointerOut);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerCancel);
    };
  }, []);

  return null;
}
