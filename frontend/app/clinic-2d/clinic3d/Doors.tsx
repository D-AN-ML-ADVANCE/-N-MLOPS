import { useLayoutEffect, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { CLINIC_ROOMS, isForecourt } from "@/lib/clinic2d-data";
import { doorwayForRoom, DOOR_H_M, DOOR_W_PX, S, WALL_T } from "./sceneSpec";

const doors = CLINIC_ROOMS.filter(room => !isForecourt(room.id)).map(room => {
  const { center, side, inward } = doorwayForRoom(room);
  return { id: room.id, inward, x: center.x, z: center.z, vertical: side !== "bottom" };
});
const half = DOOR_W_PX * S / 2;
// Local distances from each leading edge. All trim retracts inside the wall.
const parts = [
  { offset: half / 2, width: half, y: DOOR_H_M / 2, height: DOOR_H_M, depth: 0.04, color: "#dbebe9" },
  { offset: half / 2, width: half - 0.1, y: 1.55, height: 0.76, depth: 0.044, color: "#78b5c1" },
  { offset: 0.012, width: 0.024, y: DOOR_H_M / 2, height: DOOR_H_M, depth: 0.05, color: "#42616b" },
  { offset: half / 2, width: half, y: 1, height: 0.09, depth: 0.048, color: "#288d91" },
];
const stride = parts.length * 2;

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
  onDoor(id: string, exiting: boolean): void;
  closedDoorId: string | null;
  openDoorId: string | null;
  reducedMotion?: boolean;
}

export function Doors({ onDoor, openDoorId, closedDoorId, reducedMotion }: Props) {
  const panels = useRef<THREE.InstancedMesh>(null);
  const targets = useRef<THREE.InstancedMesh>(null);
  const progress = useRef<number[]>([]);
  const matrix = useRef(new THREE.Matrix4());
  const invalidate = useThree(state => state.invalidate);

  useLayoutEffect(() => {
    const mesh = panels.current!;
    const hit = targets.current!;
    const m = matrix.current;
    const color = new THREE.Color();
    doors.forEach(({ x, z, vertical }, i) => {
      progress.current[i] = 0;
      positionPanels(mesh, m, i, 0);
      for (let j = 0; j < stride; j++) {
        mesh.setColorAt(i * stride + j, color.set(parts[j % parts.length].color));
      }
      // Extend past the room pick proxy so the doorway wins from either side.
      const depth = WALL_T + 0.04;
      m.makeScale(vertical ? depth : half * 2, DOOR_H_M + 0.65, vertical ? half * 2 : depth);
      hit.setMatrixAt(i, m.setPosition(x, (DOOR_H_M + 0.65) / 2, z));
    });
    hit.computeBoundingSphere();
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  useLayoutEffect(() => { invalidate(); }, [invalidate, openDoorId, closedDoorId, reducedMotion]);

  useFrame(({ camera }, delta) => {
    const mesh = panels.current;
    if (!mesh) return;
    const step = reducedMotion ? 1 : Math.min(delta, 0.05) / 0.3;
    let moving = false;
    let dirty = false;
    for (let i = 0; i < doors.length; i++) {
      const { x, z, id } = doors[i];
      const distanceSq = (camera.position.x - x) ** 2 + (camera.position.z - z) ** 2;
      const current = progress.current[i];
      const radius = id === closedDoorId ? 0.5 : 1.25;
      const target = distanceSq <= (id === openDoorId ? 2.25 : radius ** 2) ? 1 : 0;
      if (current === target) continue;
      const next = target ? Math.min(1, current + step) : Math.max(0, current - step);
      progress.current[i] = next;
      positionPanels(mesh, matrix.current, i, next);
      dirty = true;
      if (next !== target) moving = true;
    }
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
    if (moving) invalidate();
  });

  function enter(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    if (event.instanceId == null || event.delta >= 6 || event.button !== 0 || event.distance > 6) return;
    const { id, x, z, inward } = doors[event.instanceId];
    const camera = event.camera.position;
    onDoor(id, (camera.x - x) * inward.x + (camera.z - z) * inward.y > 0);
  }

  return (
    <>
      <instancedMesh ref={panels} args={[undefined, undefined, doors.length * stride]} frustumCulled={false} receiveShadow>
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
