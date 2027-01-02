"use client";

import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { memo } from "react";
import { core, elevation } from "./levels";
import { slab } from "./wards";

type Props = {
  night: boolean;
  quality: string;
  shadows: boolean;
  floor: number;
};

export default memo(function SceneLighting({ night, quality, shadows, floor }: Props) {
  const ultra = quality === "ultra";
  if (!ultra && quality !== "high") return null;

  // Clear the corridor markings without capturing the floor itself in the depth pass.
  const y = elevation(floor) + (floor === 1 ? 0.055 : 0.015);
  return (
    <>
      <Environment key={`${night}-${quality}`} frames={1} resolution={ultra ? 128 : 64} background={false}>
        <Lightformer position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[9, 5]} color={night ? "#d3e5ff" : "#fff9ef"} intensity={night ? 0.65 : 1.5} />
        <Lightformer position={[-6, 2, 0]} rotation-y={Math.PI / 2} scale={[10, 3]} color="#b9dcff" intensity={night ? 0.3 : 1.2} />
        <Lightformer position={[4, 1, -5]} scale={[5, 2]} color="#ffe1b9" intensity={night ? 0.7 : 0.45} />
      </Environment>
      {shadows && (
        <ContactShadows
          key={`${floor}-${quality}`}
          position={[core.x + slab.x, y, core.z + slab.z]}
          scale={[slab.w, slab.d]}
          frames={1}
          resolution={ultra ? 1024 : 512}
          far={0.85}
          blur={1.5}
          opacity={0.34}
          color="#263844"
          depthWrite={false}
        />
      )}
    </>
  );
});
