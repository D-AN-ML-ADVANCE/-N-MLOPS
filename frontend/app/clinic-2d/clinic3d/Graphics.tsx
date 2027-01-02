"use client";

import { useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { Mesh } from "three";

type Props = {
  fps: 0 | 30 | 60;
  showFps: boolean;
  counter: { current: HTMLElement | null };
  shadows: boolean;
};

export default function Graphics({ fps, showFps, counter, shadows }: Props) {
  const invalidate = useThree((state) => state.invalidate);
  const elapsed = useRef(Infinity);
  const frames = useRef(0);

  useLayoutEffect(() => {
    invalidate();
  }, [fps, shadows, invalidate]);

  useLayoutEffect(() => {
    if (!showFps) return;
    frames.current = 0;
    let start = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const rate = Math.round((frames.current * 1000) / (now - start));
      if (counter.current) counter.current.textContent = String(rate);
      frames.current = 0;
      start = now;
    }, 500);
    return () => window.clearInterval(timer);
  }, [showFps, counter]);

  // Priority 1 replaces the automatic draw, after camera and scene updates.
  useFrame(({ gl, scene, camera }, delta) => {
    const interval = fps ? 1 / fps : 0;
    elapsed.current += delta;
    if (elapsed.current + 0.0001 < interval) {
      // Retry even if the animation ended on this skipped demand frame.
      invalidate();
      return;
    }
    // Carry refresh-rate rounding forward, but never catch up after idle.
    elapsed.current = elapsed.current >= 2 * interval ? 0 : elapsed.current - interval;

    if (gl.shadowMap.enabled !== shadows) {
      gl.shadowMap.enabled = shadows;
      gl.shadowMap.needsUpdate = shadows;
      scene.traverse((object) => {
        const material = (object as Mesh).material;
        if (Array.isArray(material)) {
          for (const item of material) item.needsUpdate = true;
        } else if (material) material.needsUpdate = true;
      });
    }
    gl.render(scene, camera);
    if (showFps) frames.current++;
  }, 1);

  return null;
}
