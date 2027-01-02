'use client';

import { Detailed } from '@react-three/drei';
import { useMemo, type ReactNode } from 'react';
import { Box3, Vector3 } from 'three';

// One LOD per batch, never per instance. Keep world-space instance matrices
// intact and switch only when even the nearest edge is beyond picking range.
export function BatchLOD({ points, near, far }: {
  points: readonly ({ cx: number; cz: number } | { matrix: { elements: ArrayLike<number> } })[];
  near: ReactNode;
  far: ReactNode;
}) {
  const { center, offset, distances } = useMemo(() => {
    const bounds = new Box3();
    const p = new Vector3();
    for (const point of points) {
      if ('cx' in point) p.set(point.cx, 0, point.cz);
      else p.set(point.matrix.elements[12], 0, point.matrix.elements[14]);
      bounds.expandByPoint(p);
    }
    const center = bounds.getCenter(new Vector3());
    const radius = bounds.getSize(p).length() / 2;
    return { center, offset: center.clone().negate(), distances: [0, (radius + 18) / .95] };
  }, [points]);
  return <Detailed position={center} distances={distances} hysteresis={.05}>
    <group position={offset}>{near}</group>
    <group position={offset}>{far}</group>
  </Detailed>;
}
