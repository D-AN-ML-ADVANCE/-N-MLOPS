import { useLayoutEffect, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { makeDoor, stepDoor, type SlidingDoor } from "./doorPhysics";
import { hiddenByWall } from "./lineOfSight";
import { CLINIC_ROOMS, isForecourt } from "@/lib/clinic2d-data";
import { doorwayForRoom, DOOR_H_M, DOOR_W_PX, S, WALL_T } from "./sceneSpec";

const doors = CLINIC_ROOMS.filter(room => !isForecourt(room.id)).map(room => {
  const { center, side, inward } = doorwayForRoom(room);
  return { id: room.id, inward, x: center.x, z: center.z, vertical: side !== "bottom" };
});
const half = DOOR_W_PX * S / 2;
export function createDoorStates() { return doors.map(frame => makeDoor(frame, half)); }
// Local distances from each leading edge. All trim retracts inside the wall.
const parts = [
  { offset: half / 2, width: half, y: DOOR_H_M / 2, height: DOOR_H_M, depth: 0.04, color: "#dbebe9" },
  { offset: half / 2, width: half - 0.1, y: 1.55, height: 0.76, depth: 0.044, color: "#78b5c1" },
  { offset: 0.012, width: 0.024, y: DOOR_H_M / 2, height: DOOR_H_M, depth: 0.05, color: "#42616b" },
  { offset: half / 2, width: half, y: 1, height: 0.09, depth: 0.048, color: "#288d91" },
];
const stride = parts.length * 2;

const slats = 24;
const seal = .065;
const pitch = (DOOR_H_M - seal) / slats;
const shutterSize = 6 + slats * 2;
const sliderSlots = doors.length * stride;

function positionShutter(mesh: THREE.InstancedMesh, matrix: THREE.Matrix4, i: number, progress: number, color?: THREE.Color) {
  const { x, z, vertical } = doors[i];
  let part = 0;
  function box(offset: number, bottom: number, width: number, height: number, depth: number, tint: string) {
    // Reuse P702's regular slots, then append the extra profiles.
    const slot = part < stride ? i * stride + part : sliderSlots + part - stride;
    part++;
    matrix.makeScale(vertical ? depth : width, height, vertical ? width : depth);
    matrix.setPosition(vertical ? x : x + offset, bottom + height / 2, vertical ? z + offset : z);
    mesh.setMatrixAt(slot, matrix);
    if (color) mesh.setColorAt(slot, color.set(tint));
  }
  for (const sign of [-1, 1]) box(sign * (half + .028), 0, .056, DOOR_H_M, .16, "#455b66");
  box(0, DOOR_H_M, half * 2 + .16, .22, .29, "#627985");
  box(0, DOOR_H_M + .018, half * 2 + .17, .024, .30, "#2c424d");

  const lift = progress * DOOR_H_M;
  // Clip each profile at the winding hood instead of stretching the slats.
  function strip(y: number, height: number, depth: number, tint: string) {
    const bottom = Math.min(y, DOOR_H_M);
    box(0, bottom, half * 2, Math.min(height, DOOR_H_M - bottom), depth, tint);
  }
  strip(lift, seal, .05, "#233640");
  strip(lift + .015, seal - .015, .052, "#d8a039");
  for (let j = 0; j < slats; j++) {
    const y = lift + seal + j * pitch;
    strip(y, pitch, .032, "#536875");
    strip(y + .007, pitch - .009, .046, "#bacbd2");
  }
}

function positionPanels(mesh: THREE.InstancedMesh, matrix: THREE.Matrix4, i: number, progress: number) {
  const { x, z, vertical } = doors[i];
  for (let j = 0; j < stride; j++) {
    const p = parts[j % parts.length];
    const shift = (j < parts.length ? -1 : 1) * (p.offset + half * progress);
    matrix.makeScale(vertical ? p.depth : p.width, p.height, vertical ? p.width : p.depth);
    matrix.setPosition(vertical ? x : x + shift, p.y, vertical ? z + shift : z);
    mesh.setMatrixAt(i * stride + j, matrix);
  }
}

interface Props {
  states: SlidingDoor[];
  onDoor(id: string, exiting: boolean): void;
  closedDoorId: string | null;
  openDoorId: string | null;
  reducedMotion?: boolean;
}

export function Doors({ states, onDoor, openDoorId, closedDoorId, reducedMotion }: Props) {
  const panels = useRef<THREE.InstancedMesh>(null);
  const targets = useRef<THREE.InstancedMesh>(null);
  const matrix = useRef(new THREE.Matrix4());
  const invalidate = useThree(state => state.invalidate);

  useLayoutEffect(() => {
    const mesh = panels.current!;
    const hit = targets.current!;
    const m = matrix.current;
    const color = new THREE.Color();
    doors.forEach(({ x, z, vertical }, i) => {
      if (states[i].rolling) {
        positionShutter(mesh, m, i, states[i].progress, color);
      } else {
        positionPanels(mesh, m, i, states[i].progress);
        for (let j = 0; j < stride; j++) {
          mesh.setColorAt(i * stride + j, color.set(parts[j % parts.length].color));
        }
      }
      // Extend past the room pick proxy so the doorway wins from either side.
      const depth = WALL_T + 0.04;
      m.makeScale(vertical ? depth : half * 2, DOOR_H_M + 0.65, vertical ? half * 2 : depth);
      hit.setMatrixAt(i, m.setPosition(x, (DOOR_H_M + 0.65) / 2, z));
    });
    hit.computeBoundingSphere();
    mesh.instanceMatrix.needsUpdate = true;
  }, [states]);

  useLayoutEffect(() => { invalidate(); }, [invalidate, openDoorId, closedDoorId, reducedMotion]);

  useFrame(({ camera }, delta) => {
    const mesh = panels.current;
    if (!mesh) return;
    let moving = false;
    let dirty = false;
    for (let i = 0; i < doors.length; i++) {
      const door = states[i];
      const before = door.progress;
      const preview = door.id === closedDoorId ? "closed" : door.id === openDoorId ? "open" : "auto";
      if (stepDoor(door, camera.userData.walker ?? camera.position, delta, preview, !!reducedMotion)) moving = true;
      if (before === door.progress) continue;
      if (door.rolling) positionShutter(mesh, matrix.current, i, door.progress);
      else positionPanels(mesh, matrix.current, i, door.progress);
      dirty = true;
    }
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
    if (moving) invalidate();
  });

  function enter(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    if (event.instanceId == null || event.delta >= 6 || event.button !== 0 || event.distance > 6 || hiddenByWall(event.ray, event.distance)) return;
    const { id, x, z, inward } = doors[event.instanceId];
    const camera = event.camera.userData.walker ?? event.camera.position;
    onDoor(id, (camera.x - x) * inward.x + (camera.z - z) * inward.y > 0);
  }

  return (
    <>
      <instancedMesh ref={panels} args={[undefined, undefined, sliderSlots + shutterSize - stride]} frustumCulled={false} receiveShadow>
        <boxGeometry />
        <meshStandardMaterial roughness={0.55} />
      </instancedMesh>
      <instancedMesh ref={targets} args={[undefined, undefined, doors.length]} visible={false}
        onClick={enter} onDoubleClick={event => event.stopPropagation()}>
        <boxGeometry />
        <meshBasicMaterial side={THREE.DoubleSide} />
      </instancedMesh>
    </>
  );
}
