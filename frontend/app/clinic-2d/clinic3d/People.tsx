"use client";

import { useLayoutEffect, useRef } from "react";
import { Color, Object3D, type InstancedMesh } from "three";
import { CLINIC_ROOMS } from "@/lib/clinic2d-data";
import { buildFurnitureForRoom } from "./furnitureSpec";

type Props = {
  density: 0 | 1 | 2 | 3;
  busyRooms: ReadonlySet<string>;
  mode: string;
  reducedMotion: boolean;
};

const fixtures = CLINIC_ROOMS.map(buildFurnitureForRoom);
const banks = fixtures.flat().filter(item => item.kind === "seat_bank");
// Check-in counters already include operators. Use existing clinical chairs instead.
const chairs = fixtures.flatMap(room => room.filter(item => item.kind === "doctor_chair" &&
  room.some(other => other.kind === "desk" || other.kind === "reception_counter" || other.kind === "exam_table")));
const shirts = ["#d67a55", "#6486b8", "#936ba5", "#dbab49", "#478e81"];
const tones = ["#b87c58", "#efbc92", "#885338", "#d89d74"];
const capacity = (banks.length * 6 + chairs.length) * 14;

export default function People({ density, busyRooms }: Props) {
  const ref = useRef<InstancedMesh>(null);
  const load = Math.min(6, busyRooms.size);
  useLayoutEffect(() => {
    if (!ref.current || !density) return;
    const mesh = ref.current;
    const part = new Object3D();
    const tint = new Color();
    let count = 0;
    function seated(x: number, z: number, facing: number, index: number, staff: boolean) {
      const shirt = staff ? "#159baf" : shirts[index % shirts.length];
      const skin = tones[index % tones.length];
      const trousers = "#35465b";
      const seat = staff ? .523 : .47;
      function box(dx: number, y: number, dz: number, w: number, h: number, d: number, color: string) {
        part.position.set(x + dx, y, z + facing * dz);
        part.scale.set(w, h, d);
        part.updateMatrix();
        mesh.setMatrixAt(count, part.matrix);
        mesh.setColorAt(count++, tint.set(color));
      }
      box(0, seat + .34, 0, .35, .51, .23, shirt);
      box(0, seat + .71, .02, .22, .26, .22, skin);
      box(0, seat + .825, 0, .24, .09, .25, index % 3 ? "#483630" : "#73747b");
      if (staff) box(.09, seat + .46, .12, .09, .065, .014, "#ffffff");
      for (const side of [-1, 1]) {
        box(side * .21, seat + .38, 0, .09, .32, .16, shirt);
        box(side * .19, seat + .21, .11, .09, .09, .27, skin);
        box(side * .09, seat + .07, .14, .15, .14, .44, trousers);
        box(side * .09, seat / 2, .3, .13, seat, .13, trousers);
        box(side * .09, .055, .35, .14, .1, .24, "#202c39");
      }
    }
    // Fill across banks before filling adjacent seats. Keep the centre aisle free.
    const visitors = Math.min(banks.length * 6, density * 5 + load);
    for (let i = 0; i < visitors; i++) {
      const bank = banks[i % banks.length];
      const slot = (i % banks.length + Math.floor(i / banks.length) * 5) % 6;
      if (slot === 3) continue; // Keep a seat available for the player.
      seated(bank.cx + (slot - 2.5) * .59, bank.cz - .04, -1, i, false);
    }
    chairs.slice(0, density * 2 + load).forEach((chair, i) => seated(chair.cx, chair.cz, 1, i, true));
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [density, load]);

  if (!density) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, capacity]} raycast={() => {}}>
      <boxGeometry />
      <meshStandardMaterial roughness={.85} />
    </instancedMesh>
  );
}
