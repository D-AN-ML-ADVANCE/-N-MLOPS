import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import type { ClinicControls } from "./controls";

type Props = {
  controlsRef: { current: ClinicControls | null };
  seated: boolean;
  wheelchair: boolean;
  reducedMotion: boolean;
};

type XYZ = [number, number, number];
const sides = [-1, 1];
const navy = "#283950", teal = "#258782", skin = "#bc805d", rubber = "#202733";

function Block({ at, size, color }: { at: XYZ; size: XYZ; color: string }) {
  return <mesh position={at}>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} />
  </mesh>;
}

function Wheelchair() {
  return <group>
    <Block at={[0, .445, 0]} size={[.52, .07, .45]} color={navy} />
    <Block at={[0, .69, .21]} size={[.5, .5, .06]} color={navy} />
    <Block at={[0, .1, -.46]} size={[.4, .03, .24]} color={rubber} />
    {sides.map(side => <group key={side}>
      <Block at={[side * .21, .26, -.34]} size={[.03, .34, .04]} color="#869aab" />
      <mesh position={[side * .21, .08, -.34]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[.08, .08, .045, 12]} />
        <meshStandardMaterial color={rubber} />
      </mesh>
      <group position={[side * .29, .32, .08]} rotation={[0, Math.PI / 2, 0]}>
        <mesh>
          <torusGeometry args={[.295, .025, 6, 24]} />
          <meshStandardMaterial color={rubber} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[.28, .28, .025, 24]} />
          <meshStandardMaterial color="#96adbd" />
        </mesh>
      </group>
    </group>)}
  </group>;
}

export default function Avatar({ controlsRef, seated, wheelchair, reducedMotion }: Props) {
  const root = useRef<Group>(null);
  const legs = useRef<(Group | null)[]>([]);
  const arms = useRef<(Group | null)[]>([]);
  const phase = useRef(0);
  const sitting = wheelchair || seated;

  useFrame(({ camera }) => {
    const avatar = root.current;
    if (!avatar) return;
    const pose = controlsRef.current?.getWalkPose();
    if (!pose) {
      avatar.visible = false;
      return;
    }
    const { x, z } = pose.pos;
    const distance = avatar.visible ? Math.hypot(x - avatar.position.x, z - avatar.position.z) : 0;
    avatar.position.set(x, 0, z);
    avatar.rotation.y = -pose.yawDeg * Math.PI / 180;
    avatar.visible = Math.hypot(camera.position.x - x, camera.position.z - z) >= .7;
    const walking = !sitting && !reducedMotion && distance > .0001;
    phase.current = walking ? phase.current + distance * 5 : 0;
    const swing = Math.sin(phase.current) * .38;
    sides.forEach((side, i) => {
      const leg = legs.current[i], arm = arms.current[i];
      if (leg) leg.rotation.x = sitting ? Math.PI / 2 : side * swing;
      if (arm) arm.rotation.x = sitting ? .55 : -side * swing;
    });
  });

  return <group ref={root} visible={false}>
    {wheelchair && <Wheelchair />}
    <group position={[0, sitting ? (wheelchair ? .56 : .5) : .86, 0]}>
      <Block at={[0, .25, 0]} size={[.4, .55, .24]} color={teal} />
      <Block at={[0, .53, 0]} size={[.16, .14, .16]} color={skin} />
      <mesh position={[0, .7, 0]}>
        <sphereGeometry args={[.165, 10, 8]} />
        <meshStandardMaterial flatShading color={skin} />
      </mesh>
      <mesh position={[0, .74, .02]}>
        <sphereGeometry args={[.17, 10, 5, 0, Math.PI * 2, 0, 1.65]} />
        <meshStandardMaterial flatShading color="#392e30" />
      </mesh>
      {sides.map((side, i) => <group key={side}>
        <group ref={node => { arms.current[i] = node; }} position={[side * .245, .46, 0]}>
          <Block at={[0, -.18, 0]} size={[.1, .46, .14]} color={teal} />
          <Block at={[0, -.46, 0]} size={[.09, .12, .1]} color={skin} />
        </group>
        <group ref={node => { legs.current[i] = node; }} position={[side * .1, 0, 0]}>
          <Block at={[0, -.17, 0]} size={[.17, .46, .16]} color={navy} />
          <group position={[0, -.4, 0]} rotation={[sitting ? -Math.PI / 2 : 0, 0, 0]}>
            <Block at={[0, -.17, 0]} size={[.15, .42, .15]} color={navy} />
            <Block at={[0, -.41, -.05]} size={[.16, .1, .26]} color={rubber} />
          </group>
        </group>
      </group>)}
    </group>
  </group>;
}
