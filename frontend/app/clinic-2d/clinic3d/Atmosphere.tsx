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
  exterior: boolean;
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
  uniform float cover, cloudOffset;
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
      p.x -= cloudOffset;
      float n = .65*noise(p)+.25*noise(p*2.31)+.1*noise(p*5.2);
      float cloud = smoothstep(.83-cover*.73,1.03-cover*.73,n);
      vec3 vapor = mix(zenith,horizon,.45+.55*n);
      sky = mix(sky,vapor,cloud*smoothstep(.02,.22,d.y));
    }
    gl_FragColor = vec4(sky,1.0);
    #include <colorspace_fragment>
  }`;

function drops(count: number, snow: boolean, exterior: boolean) {
  let seed = 173;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const positions = new Float32Array(count * (snow ? 3 : 6));
  for (let i = 0; i < positions.length;) {
    const x = random() * 1800 - 300;
    const z = random() * (FLOOR_H + 300) - 200;
    // sceneSpec slab spans [10,1190] x [40,796]. Keep a gutter around it.
    const roof = x >= -24 && x <= FLOOR_W + 24 && z >= 30 && z <= 818;
    if (roof && !exterior) continue;
    const wx = (x - FLOOR_W / 2) * S;
    const wz = (z - FLOOR_H / 2) * S;
    const y = random() + (roof ? 2 : 0);
    positions[i++] = wx;
    positions[i++] = y;
    positions[i++] = wz;
    if (!snow) {
      positions[i++] = wx;
      positions[i++] = y;
      positions[i++] = wz;
    }
  }
  return positions;
}

// Store immutable particle seeds. Both ends wrap together, even in a storm.
const fallShader = `
  uniform float weatherSeconds, speed, wind, streak;
  varying float alpha;
  void main() {
    bool roof = position.y > 1.5;
    float height = roof ? 5.0 : 17.0;
    float phase = fract(position.y + weatherSeconds * speed / height);
    float tail = mod(float(gl_VertexID), 2.0) * streak;
    vec3 p = position;
    p.y = (roof ? 11.95 : .02) + height * (1.0 - phase) + tail;
    p.x += (phase - .5) * wind - tail * wind / height;
    if (streak == 0.0) p.x += .34 * sin(weatherSeconds * 1.3 + position.z * 3.0);
    alpha = smoothstep(0.0, .06, phase) * (1.0 - smoothstep(.965, 1.0, phase));
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * eye;
    gl_PointSize = clamp(64.0 / max(1.0, -eye.z), 1.8, 5.0);
  }`;
const dropShader = `
  uniform vec3 tint;
  varying float alpha;
  void main() {
    gl_FragColor = vec4(tint, alpha * .67);
    #include <colorspace_fragment>
  }`;

function Precipitation({ kind, low, mode, night, exterior }: Props) {
  const snow = kind === 'snow', storm = kind === 'storm';
  const count = (low ? 900 : 3000) * (storm ? 2 : 1);
  const positions = useMemo(() => drops(count, snow, exterior), [count, snow, exterior]);
  const material = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({
    weatherSeconds: { value: 0 },
    speed: { value: snow ? 1.1 : storm ? 14 : 9 },
    wind: { value: storm ? 2.2 : 1.1 },
    streak: { value: snow ? 0 : (storm ? .62 : .43) * (mode === 'walk' ? 1 : 1.45) },
    tint: { value: new THREE.Color(night ? '#accbea' : '#eefaff') },
  }), [mode, night, snow, storm]);
  useFrame((_, delta) => {
    if (material.current) material.current.uniforms.weatherSeconds.value += Math.min(.12, delta);
  });
  const particles = <>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
    <shaderMaterial ref={material} uniforms={uniforms} vertexShader={fallShader} fragmentShader={dropShader}
      transparent depthWrite={false} />
  </>;
  // Shader positions differ from the seed bounding box.
  return snow ? <points frustumCulled={false} raycast={() => null}>{particles}</points>
    : <lineSegments frustumCulled={false} raycast={() => null}>{particles}</lineSegments>;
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
    cloudOffset: { value: 0 },
  }), [horizon, top, night, cover]);
  const sky = useRef<THREE.ShaderMaterial>(null);
  const invalidate = useThree(state => state.invalidate);
  const wet = kind === 'rain' || kind === 'storm' || kind === 'snow';
  const moving = wet && !props.reducedMotion;
  useEffect(() => {
    if (!moving) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) invalidate();
    }, props.low ? 80 : 40);
    return () => window.clearInterval(timer);
  }, [invalidate, props.low, moving]);
  useFrame((_, delta) => {
    if (moving && sky.current) sky.current.uniforms.cloudOffset.value += Math.min(.12, delta) * (kind === 'storm' ? .09 : .035);
  });
  const mist = kind === "fog";
  const overview = mode !== "walk";
  return <>
    <fog attach="fog" args={[horizon, overview ? 85 : mist ? 9 : 42, overview ? 220 : mist ? 58 : 150]} />
    <mesh frustumCulled={false} renderOrder={1000} raycast={() => null}>
      <sphereGeometry args={[1, 24, 16]} />
      <shaderMaterial ref={sky} side={THREE.BackSide} depthWrite={false} uniforms={uniforms}
        vertexShader={vertexShader} fragmentShader={fragmentShader} />
    </mesh>
    {moving && <Precipitation {...props} />}
  </>;
}
