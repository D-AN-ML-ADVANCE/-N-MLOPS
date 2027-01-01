'use client';

import { AdaptiveDpr, PerformanceMonitor } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { Quaternion, Vector3 } from 'three';

const fixed = { low: .8, medium: 1, high: 1.5, ultra: 2 };

// Canvas keeps the device cap as initialDpr even when booting in a fixed
// preset. Reconcile after Canvas.configure (resize) and AdaptiveDpr cleanup.
export default function Resolution({ quality, fps }: {
  quality: 'auto' | keyof typeof fixed; fps: number;
}) {
  const get = useThree(s => s.get);
  const dpr = useThree(s => s.viewport.dpr);
  const current = useThree(s => s.performance.current);
  useEffect(() => {
    const state = get();
    const target = quality === 'auto' ? state.viewport.initialDpr * current : fixed[quality];
    if (state.viewport.dpr !== target) state.setDpr(target);
  }, [quality, current, dpr, get]);
  return quality === 'auto' ? <AutoResolution fps={fps} /> : null;
}

function AutoResolution({ fps }: { fps: number }) {
  const [position] = useState(() => new Vector3());
  const [rotation] = useState(() => new Quaternion());
  const moving = useThree(s => s.performance.current < 1);
  const set = useThree(s => s.set);
  const min = useThree(s => s.performance.min);
  // Only sample motion bursts. Idle time between demand frames is not GPU lag.
  useFrame(({ camera, performance }) => {
    if (position.distanceToSquared(camera.position) < 1e-8 &&
        1 - Math.abs(rotation.dot(camera.quaternion)) < 1e-9) return;
    position.copy(camera.position);
    rotation.copy(camera.quaternion);
    performance.regress();
  });
  return <>
    <AdaptiveDpr />
    {moving && <PerformanceMonitor iterations={4} ms={250} threshold={.6}
      bounds={() => fps === 30 ? [22, 29] : [34, 54]}
      factor={(min - .7) / .25} step={.2}
      onChange={({ factor }) => {
        const next = Math.round(70 + 25 * factor) / 100;
        if (next !== min) set(s => ({ performance: { ...s.performance, min: next } }));
      }} />}
  </>;
}
