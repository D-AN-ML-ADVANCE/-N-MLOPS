"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { FLOOR_W, FLOOR_H, METRES_PER_UNIT as S } from "@/lib/clinic2d-data";

type Props = {
  kind: "clear" | "cloud" | "fog" | "rain" | "snow" | "storm";
  night: boolean;
  reducedMotion: boolean;
  low: boolean;
  mode: string;
};

const palettes = {
  clear: ["#ffeeda", "#428bdc", 0.26],
  cloud: ["#e4edf2", "#6896be", 0.62],
  fog: ["#d5dfe3", "#a5b9c6", 0.75],
  rain: ["#bdcedb", "#536f90", 0.78],
  snow: ["#eff6ff", "#92acca", 0.67],
  storm: ["#95aabb", "#344661", 0.94],
} as const;

// Ignore camera translation and place the dome at the far depth plane.
const vertexShader = `
  varying vec3 direction;
  void main() {
    direction = position;
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = clip.xyww;
  }`;

const fragmentShader = `
  varying vec3 direction;
  uniform vec3 horizon, zenith, disc;
  uniform float cover;
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
               mix(hash(i+vec2(0,1)), hash(i+1.0), f.x), f.y);
  }
  void main() {
    vec3 d = normalize(direction);
    vec3 sky = mix(horizon, zenith, smoothstep(-.08,.76,d.y));
    if (d.y > 0.0) {
      float r = length(d-normalize(vec3(.37,.29,-1.0)));
      sky = mix(sky, disc, (1.0-smoothstep(.041,.045,r)+.48*exp(-8.0*r))
                            * (1.0-.65*cover));
      vec2 p = d.xz * 2.6 / (d.y+.12);
      float n = .65*noise(p)+.25*noise(p*2.31)+.1*noise(p*5.2);
      float cloud = smoothstep(.83-cover*.73,1.03-cover*.73,n);
      vec3 vapor = mix(zenith,horizon,.45+.55*n);
      sky = mix(sky,vapor,cloud*smoothstep(.02,.22,d.y));
    }
    gl_FragColor = vec4(sky,1.0);
    #include <colorspace_fragment>
  }`;

function drops(count: number, snow: boolean) {
  let seed = 173;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const positions = new Float32Array(count * (snow ? 3 : 6));
  for (let i = 0; i < positions.length;) {
    const x = random() * 1800 - 300;
    const z = random() * (FLOOR_H + 300) - 200;
    // sceneSpec slab spans [10,1190] x [40,796]. Keep a gutter around it.
    if (x >= 0 && x <= FLOOR_W && z >= 30 && z <= 818) continue;
    const wx = (x - FLOOR_W / 2) * S;
    const wz = (z - FLOOR_H / 2) * S;
    const y = random() * 8;
    positions[i++] = wx;
    positions[i++] = y;
    positions[i++] = wz;
    if (!snow) {
      positions[i++] = wx + .045;
      positions[i++] = y + .32;
      positions[i++] = wz;
    }
  }
  return new THREE.BufferAttribute(positions, 3);
}

function Precipitation({ kind, low, reducedMotion, mode, night }: Props) {
  const snow = kind === "snow";
  const count = (low ? 450 : 1500) * (kind === "storm" ? 2 : 1);
  const buffer=useRef<THREE.BufferAttribute>(null);
  const positions = useMemo(() => drops(count, snow), [count, snow]);
  const invalidate = useThree(state => state.invalidate);
  const moving = !reducedMotion && mode === "walk";
  const last = useRef(0);
  useEffect(() => {
    if (!moving) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) invalidate();
    }, low ? 66 : 40);
    return () => window.clearInterval(timer);
  }, [invalidate, low, moving]);

  useFrame(({ clock }) => {
    if (!moving) return;
    const positions=buffer.current;
    if(!positions) return;
    const dt = Math.min(.1, clock.elapsedTime - last.current);
    last.current = clock.elapsedTime;
    for (let i = 0; i < positions.count; i += snow ? 1 : 2) {
      const y = (positions.getY(i) + 8 - dt * (snow ? .85 : 8)) % 8;
      positions.setY(i, y);
      if (!snow) positions.setY(i + 1, y + .32);
    }
    positions.needsUpdate = true;
  });

  const geometry = <bufferGeometry><primitive ref={buffer} object={positions} attach="attributes-position" /></bufferGeometry>;
  return snow ? (
    <points raycast={() => null}>
      {geometry}
      <pointsMaterial size={.065} transparent opacity={.84} depthWrite={false} />
    </points>
  ) : (
    <lineSegments raycast={() => null}>
      {geometry}
      <lineBasicMaterial color={night ? "#accbea" : "#e1f4ff"} transparent opacity={.44} depthWrite={false} />
    </lineSegments>
  );
}

export default function Atmosphere(props: Props) {
  const { kind, night, mode } = props;
  const [edge, top, cover] = palettes[kind];
  const horizon = night ? "#394e70" : edge;
  const uniforms = useMemo(() => ({
    horizon: { value: new THREE.Color(horizon) },
    zenith: { value: new THREE.Color(night ? "#08132f" : top) },
    disc: { value: new THREE.Color(night ? "#e3efff" : "#fff5bf") },
    cover: { value: cover },
  }), [horizon, top, night, cover]);
  const mist = kind === "fog";
  const overview = mode !== "walk";
  return <>
    <fog attach="fog" args={[horizon, overview ? 85 : mist ? 9 : 42, overview ? 220 : mist ? 58 : 150]} />
    <mesh frustumCulled={false} renderOrder={1000} raycast={() => null}>
      <sphereGeometry args={[1, 24, 16]} />
      <shaderMaterial side={THREE.BackSide} depthWrite={false} uniforms={uniforms}
        vertexShader={vertexShader} fragmentShader={fragmentShader} />
    </mesh>
    {(kind === "rain" || kind === "storm" || kind === "snow") && <Precipitation {...props} />}
  </>;
}
