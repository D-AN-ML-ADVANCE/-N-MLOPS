import * as THREE from "three";
import { CLINIC_ROOMS } from "@/lib/clinic2d-data";
import { wallBoxesForRoom } from "./sceneSpec";

const walls = CLINIC_ROOMS.flatMap(room => wallBoxesForRoom(room)).map(({cx, cz, w, d, h, y0}) =>
  new THREE.Box3(new THREE.Vector3(cx-w/2, y0, cz-d/2), new THREE.Vector3(cx+w/2, y0+h, cz+d/2)));

export function hiddenByWall(ray: THREE.Ray, distance: number) {
  const hit = new THREE.Vector3();
  return walls.some(box => ray.intersectBox(box, hit) && hit.distanceTo(ray.origin) < distance - .01);
}
