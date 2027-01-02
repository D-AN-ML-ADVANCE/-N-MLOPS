'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, DoubleSide, Euler, InstancedMesh, Matrix4, Quaternion, Vector2, Vector3 } from 'three';
import { exteriorBeds, hedges, rectToWorld } from './sceneSpec';
import { BatchLOD } from './BatchLOD';
import type { Ward } from './wards';

// Curved, folded blades with gold margins and alternating transverse markings.
// Pothos has two rounded lobes, a bright midrib and a trailing tip instead.
function leafData(heart: boolean, coarse = false) {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const columns = coarse ? [-.75, .75] : [-1, -.81, -.055, .055, .81, 1];
  const widths = coarse ? [.45, 1, .05] : heart ? [.45, .84, 1, .96, .82, .62, .43, .22, .01]
    : [.24, .65, .93, 1, .94, .96, .83, .52, .23, .015];
  widths.forEach((width, i) => {
    const t = i / (widths.length - 1);
    columns.forEach((u, j) => {
      const edge = Math.abs(u), lobe = heart && i === 0 && edge > .5 ? -.14 : 0;
      const y = t + lobe + (heart ? 0 : Math.sin(i * 3 + u * 4) * .016 * width);
      const ridge = (1 - edge) * width;
      positions.push(u * width, y, heart ? .28 * ridge + .48 * t * t : .22 * ridge + 1.1 * t * t);
      const tint = heart ? (edge < .1 ? '#d5e987' : u < 0 ? '#71be51' : '#459745')
        : edge === 1 ? '#ffda58' : (i + (u > 0 ? 1 : 0)) % 3 === 0 ? '#75b686' : '#33865b';
      colors.push(...new Color(tint).multiplyScalar(.44 + .66 * t).toArray());
      if (i && j) {
        const a = i * columns.length + j, b = a - columns.length;
        indices.push(b - 1, b, a, b - 1, a, a - 1);
      }
    });
  });
  return { positions: new Float32Array(positions), colors: new Float32Array(colors), indices: new Uint16Array(indices) };
}
const blade = leafData(false), heart = leafData(true);
const distantBlade = leafData(false, true), distantHeart = leafData(true, true);
type Leaf = { matrix: Matrix4; color: Color };

function planting(rooms?: Ward[]) {
  const swords: Leaf[] = [], vines: Leaf[] = [];
  let firstOutdoor = 0;
  let seed = 137;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function add(list: Leaf[], x: number, y: number, z: number, yaw: number, tilt: number,
               width: number, length: number, tint: string) {
    const rotation = new Quaternion().setFromEuler(new Euler(tilt, yaw, 0, 'YXZ'));
    const matrix = new Matrix4().compose(new Vector3(x, y, z), rotation, new Vector3(width, length, width));
    list.push({ matrix, color: new Color(tint) });
  }
  function snake(x: number, y: number, z: number, height: number) {
    const phase = random() * Math.PI * 2;
    for (let i = 0; i < 10; i++) {
      const angle = phase + i * 2.4, outer = i / 10;
      const radius = .08 * outer;
      add(swords, x + radius * Math.sin(angle), y - .012, z + radius * Math.cos(angle), angle,
        .025 + outer * .46, .058 + random() * .025, height * (1 - outer * .51) * (.88 + random() * .18),
        i % 4 ? '#fffde8' : '#a9e7c8');
    }
  }
  function pothos(x: number, y: number, z: number, side: number) {
    for (let i = 0; i < 11; i++) {
      add(vines, x, y, z, i * 2.4, .64 + random() * .98, .115, .22 + random() * .12,
        i % 3 === 0 ? '#fff58b' : '#cbffdf');
    }
    // Overlapping hearts spill over the rim towards the visitor.
    for (let i = 0; i < 5; i++) {
      add(vines, x + side * (.22 + i * .015), y + .08 - i * .075, z + .045 * Math.sin(i * 2),
        side * Math.PI / 2 + (i % 2 ? -.65 : .65), 2.78, .09 - i * .007, .16, '#d6ffc1');
    }
  }
  if (rooms) {
    for (const room of rooms) {
      if (room.kind !== 'garden') continue;
      for (let i = -5; i <= 5; i++) {
        const z = room.z + i * .066 * room.depth;
        const stagger = (i % 2 ? 1 : -1) * (.06 + random() * .06);
        snake(room.aisle + room.side * (7.36 + stagger), .595, z, 1.13 + random() * .56);
      }
      for (let i = -3; i <= 3; i++) {
        const z = room.z + i * .11 * room.depth;
        pothos(room.aisle + room.side * 6.86, .595, z, -room.side);
      }
    }
  } else {
    for (const bed of hedges) {
      const { cx, cz } = rectToWorld(bed);
      const side = bed.side;
      for (let i = -2; i <= 2; i++) {
        const offset = i % 2 ? .04 : .22;
        snake(cx - side * offset, .45, cz + i * .255, 1 + random() * .42);
      }
      for (const dz of [-.51, 0, .51]) {
        pothos(cx + side * .34, .45, cz + dz, side);
      }
    }
    // Indoor ground-floor gardens share the blade batch but not the wind.
    firstOutdoor = swords.length;
    for (const bed of exteriorBeds) {
      const { cx, cz, w, d } = rectToWorld(bed);
      const span = Math.max(w, d);
      const count = Math.max(2, Math.ceil(span / .33));
      for (let i = 0; i < count; i++) {
        const along = (i + .5 + (random() - .5) * .14) * span / count - span / 2;
        const across = (i % 2 ? 1 : -1) * Math.min(w, d) * .15;
        snake(cx + (w > d ? along : across), .30, cz + (w > d ? across : along),
          .75 + .35 * Math.sin(i * .65) ** 2 + random() * .23);
      }
    }
  }
  return { swords, vines, firstOutdoor };
}

type Wind = { value: Vector2; firstOutdoor: number };

function Leaves({ leaves, shape, wind }: { leaves: Leaf[]; shape: typeof blade; wind?: Wind }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    mesh.geometry.computeVertexNormals();
    leaves.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [leaves]);
  return <instancedMesh ref={ref} args={[undefined, undefined, leaves.length]} raycast={() => null} receiveShadow>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[shape.positions, 3]} />
      <bufferAttribute attach="attributes-color" args={[shape.colors, 3]} />
      <bufferAttribute attach="index" args={[shape.indices, 1]} />
    </bufferGeometry>
    {wind ? <meshLambertMaterial key="wind" side={DoubleSide} vertexColors onBeforeCompile={shader => {
      shader.uniforms.leafWind = wind;
      shader.uniforms.firstOutdoor = { value: wind.firstOutdoor };
      shader.vertexShader = `uniform vec2 leafWind; uniform int firstOutdoor;\n` + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        if (gl_InstanceID >= firstOutdoor) {
        vec2 root = instanceMatrix[3].xz;
        float phase = leafWind.x - dot(root, vec2(0.52, 0.21));
        float bend = leafWind.y * (0.55 + 0.35 * sin(phase) + 0.1 * sin(phase * 2.7));
        // Project world wind onto the scaled local axes, keeping each root fixed.
        mat3 axes = mat3(instanceMatrix);
        vec3 scales = vec3(dot(axes[0], axes[0]), dot(axes[1], axes[1]), dot(axes[2], axes[2]));
        transformed += (vec3(1.0, 0.0, 0.25) * axes) / scales
          * (bend * sqrt(scales.y) * position.y * position.y);
        }
      `);
    }} /> : <meshLambertMaterial side={DoubleSide} vertexColors />}
  </instancedMesh>;
}

type Props = {
  rooms?: Ward[];
  weather?: 'clear' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';
  reduced?: boolean;
};

export default function Foliage({ rooms, weather, reduced }: Props) {
  const strength = rooms || reduced ? 0 : weather === 'storm' ? .105 : weather === 'rain' ? .065 : weather === 'snow' ? .03 : 0;
  const { swords, vines, firstOutdoor } = useMemo(() => planting(rooms), [rooms]);
  const wind = useMemo(() => ({ value: new Vector2(), firstOutdoor }), [firstOutdoor]);
  useFrame((_, delta) => {
    if (strength) wind.value.set(wind.value.x + Math.min(delta, .12) * (weather === 'storm' ? 3.4 : 2.1), strength);
  });
  const activeWind = strength ? wind : undefined;
  const points = useMemo(() => [...swords, ...vines], [swords, vines]);
  return <BatchLOD points={points} near={<>
    <Leaves wind={activeWind} leaves={swords} shape={blade} />
    <Leaves leaves={vines} shape={heart} />
  </>} far={<>
    <Leaves wind={activeWind} leaves={swords} shape={distantBlade} />
    <Leaves leaves={vines} shape={distantHeart} />
  </>} />;
}
