'use client';

import { CameraControls, Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { PerspectiveCamera, Vector3 } from 'three';
import { roomById } from '@/lib/clinic2d-data';
import { roomNameFor } from '@/lib/clinic2d-i18n';
import { rectToWorld } from './sceneSpec';

export const tourLabels: Record<string, [string, string]> = {
  vi: ['Tham quan 3D', 'Dừng tham quan'], en: ['3D tour', 'Stop tour'],
  fr: ['Visite 3D', 'Arrêter'], es: ['Visita 3D', 'Detener'],
  zh: ['3D 导览', '停止导览'], hi: ['3D भ्रमण', 'भ्रमण रोकें'],
};

export function RoomInfo({ id, locale, token, line }: { line?: import("../LiveBoard").BoardLine;  id: string; locale: string; token?: string | number | null }) {
  const room = roomById(id);
  if (!room) return null;
  const { cx, cz } = rectToWorld(room.rect);
  return <Html center position={[cx, 2.4, cz]} zIndexRange={[3, 2]}
    style={{ pointerEvents: 'none' }}>
    <div aria-hidden="true" data-room-info={room.code}
      className="max-w-[min(42vw,14rem)] truncate rounded-lg border border-teal-300 bg-slate-950/95 px-2 py-1 text-xs font-semibold text-white shadow">
      <span className="text-teal-200">{room.code}{token != null && ' · #' + token}</span> {roomNameFor(room, locale)}
      {line && <div data-room-activity={line.phase} className="mt-1 border-t border-white/20 pt-1 text-center tabular-nums">
        <span className={line.phase === 'waiting' ? 'text-amber-200' : 'text-teal-200'}>{line.label}</span>
        {line.token !== null && ' · ' + line.waitLabel} {line.waiting}
      </div>}
    </div>
  </Html>;
}

// A detached camera and input surface keep Drei off the walk/orbit listeners.
// CameraRig pauses its step for this opt-in flyover, but retains its pose.
export function ExteriorTour({ stop }: { stop: () => void }) {
  const camera = useThree(s => s.camera);
  const invalidate = useThree(s => s.invalidate);
  const ref = useRef<ComponentRef<typeof CameraControls>>(null);
  const [proxy] = useState(() => new PerspectiveCamera());
  const [surface] = useState(() => document.createElement('div'));
  useLayoutEffect(() => {
    const controls = ref.current!;
    const origin = camera.position.clone();
    const rotation = camera.quaternion.clone();
    const direction = camera.getWorldDirection(new Vector3());
    const target = origin.clone().addScaledVector(direction, origin.y / Math.max(.01, -direction.y));
    controls.setLookAt(origin.x, origin.y, origin.z, target.x, target.y, target.z, false);
    controls.update(0);
    let active = true;
    async function fly() {
      await controls.setLookAt(-38, 22, 54, 0, 4, 5, true);
      if (!active) return;
      await controls.setLookAt(38, 18, 54, 0, 4, 5, true);
      if (!active) return;
      await controls.setLookAt(origin.x, origin.y, origin.z, target.x, target.y, target.z, true);
      if (active) stop();
    }
    void fly();
    invalidate();
    return () => {
      active = false;
      camera.position.copy(origin);
      camera.quaternion.copy(rotation);
      camera.updateMatrixWorld();
      invalidate();
    };
  }, [camera, invalidate, stop]);
  useFrame(() => {
    camera.position.copy(proxy.position);
    camera.quaternion.copy(proxy.quaternion);
    camera.updateMatrixWorld();
  });
  return <CameraControls ref={ref} camera={proxy} domElement={surface} smoothTime={.65} />;
}
