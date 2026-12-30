'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, InstancedMesh, Matrix4, Vector3 } from 'three';
import { CLINIC_ROOMS, isForecourt } from '@/lib/clinic2d-data';
import { rectToWorld, WALL_H, WALL_T } from './sceneSpec';

type Props = {
  mode: string; exterior: boolean; night: boolean; cooling: boolean;
  heating: boolean; boost: boolean; low: boolean; reducedMotion: boolean;
};
type Part = [number, number, number, number, number, number, string];

// Building's two penthouses have caps 1.26 m above the roof slab.
const roof = rectToWorld({ x: 20, y: 60, w: 1160, h: 756 });
const cap = 5.1 + 2 * 3.35 + 1.26;
const fans = [-15, 15].flatMap(offset => [-2.1, 2.1].map(dx => roof.cx + offset + dx));
const zFan = roof.cz - 8;
const wells: Part[] = fans.flatMap((x): Part[] => [
  [x, cap + .1, zFan, 3.6, .2, 3.6, '#66828d'],
  [x, cap + .21, zFan, 3.32, .04, 3.32, '#152c39'],
  [x, cap + .33, zFan, .65, .2, .65, '#e4ecea'],
]);

function Parts({ parts, round = false, lit = false }: { parts: Part[]; round?: boolean; lit?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const matrix = new Matrix4(), tint = new Color();
    parts.forEach(([x, y, z, w, h, d, color], i) => {
      mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z));
      mesh.setColorAt(i, tint.set(color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [parts]);
  return <instancedMesh ref={ref} args={[undefined, undefined, parts.length]} raycast={() => null}>
    {round ? <cylinderGeometry args={[.5, .5, 1, 32]} /> : <boxGeometry />}
    {lit ? <meshBasicMaterial toneMapped={false} /> : <meshStandardMaterial />}
  </instancedMesh>;
}

const bladeScale = new Vector3(1.32, .085, .42);
function Rotors({ speed, low }: { speed: number; low: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  const invalidate = useThree(state => state.invalidate);
  const matrix = useMemo(() => new Matrix4(), []);
  const angle = useRef(0);
  useEffect(() => {
    if (!speed) return;
    const timer = window.setInterval(() => invalidate(), low ? 100 : 40);
    return () => window.clearInterval(timer);
  }, [speed, low, invalidate]);
  useFrame((_, delta) => {
    const mesh = ref.current!;
    if (!speed && mesh.boundingSphere) return;
    angle.current += Math.min(delta, .15) * speed;
    for (let i = 0; i < fans.length; i++) {
      for (let j = 0; j < 5; j++) {
        const a = angle.current + i + j * 2 * Math.PI / 5;
        matrix.makeRotationY(a + .22).scale(bladeScale)
          .setPosition(fans[i] + .86 * Math.cos(a), cap + .29, zFan - .86 * Math.sin(a));
        mesh.setMatrixAt(i * 5 + j, matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (!mesh.boundingSphere) mesh.computeBoundingSphere();
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, fans.length * 5]} raycast={() => null}>
    <boxGeometry /><meshStandardMaterial color="#b4d4dc" />
  </instancedMesh>;
}

export default function Hvac({ mode, exterior, night, cooling, heating, boost, low, reducedMotion }: Props) {
  const outside = mode === 'overview' && exterior;
  const light = cooling ? '#42ddff' : heating ? '#ff9642' : boost ? '#52ffd4' : night ? '#456774' : '#71919b';
  const { solid, indicators } = useMemo(() => {
    const solid: Part[] = [], indicators: Part[] = [];
    if (outside) {
      for (const x of fans) {
        solid.push([x, cap - .7, zFan + 2.52, 3.6, .84, .06, '#223c49']);
        for (let i = 0; i < (low ? 3 : 6); i++) {
          solid.push([x, cap - 1 + i * (low ? .3 : .12), zFan + 2.58, 3.5, .06, .13, '#c1d1d2']);
        }
        indicators.push([x, cap + .025, zFan + 2.2, 2.6, .05, .15, light]);
      }
    } else {
      for (const room of CLINIC_ROOMS) {
        if (isForecourt(room.id)) continue;
        const { cx, cz, w, d } = rectToWorld(room.rect);
        const z = cz - d / 2 + WALL_T / 2, width = Math.min(1.85, w * .7);
        solid.push([cx, WALL_H - .36, z + .17, width, .55, .36, '#e7eff1'],
          [cx, WALL_H - .5, z + .36, width * .9, .16, .035, '#193649']);
        if (!low) solid.push([cx, WALL_H - .5, z + .39, width * .88, .025, .08, '#92b3be']);
        indicators.push([cx + width * .32, WALL_H - .25, z + .36, .23, .065, .03, light],
          [cx, WALL_H - .08, z + .22, width * .8, .02, .07, light]);
      }
    }
    return { solid, indicators };
  }, [outside, low, light]);
  const speed = reducedMotion ? 0 : boost ? 4 : cooling || heating ? 2 : 0;
  return <group name="HVAC">
    <Parts parts={solid} /><Parts parts={indicators} lit />
    {outside && <><Parts parts={wells} round /><Rotors speed={speed} low={low} /></>}
  </group>;
}
