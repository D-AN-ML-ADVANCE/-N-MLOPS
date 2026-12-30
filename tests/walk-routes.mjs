// node tests/walk-routes.mjs after installing frontend dependencies
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const ts = createRequire(new URL('../frontend/package.json',import.meta.url))('typescript');
const cache = new Map();
function load(id) {
  if (cache.has(id)) return cache.get(id);
  const name = id.startsWith('@/') ? id.slice(2) : 'app/clinic-2d/clinic3d/'+id;
  const source = readFileSync(new URL('../frontend/'+name+'.ts',import.meta.url),'utf8');
  const js = ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020});
  const exports = {};
  cache.set(id,exports);
  Function('require','exports',js)(load,exports);
  return exports;
}
const {CLINIC_ROOMS:rooms, ENTRANCE_POINT, ER_ENTRANCE_POINT} = load('@/lib/clinic2d-data');
const {toWorld,buildColliders} = load('./sceneSpec');
const {furnitureColliders,buildAllFurniture} = load('./furnitureSpec');
const {arrival,boom,walkRadius} = load('./walkSpace');
const {planWalk} = load('./walkPlanner');
const starts = [ENTRANCE_POINT,ER_ENTRANCE_POINT].map(p=>toWorld(p.x,p.y));
const boxes = [...buildColliders(rooms).filter(b=>!b.tag.startsWith('furniture:')),
  ...furnitureColliders(buildAllFurniture(rooms)).filter(b=>!starts.some(p=>
    b.minX<p.x+.35 && b.maxX>p.x-.35 && b.minZ<p.z+.35 && b.maxZ>p.z-.35))];
let count=0;
const failed=[];
for (const radius of [walkRadius(false),walkRadius(true)]) for (const start of starts) for (const room of rooms) {
  const goal=arrival(room.id);
  const path=planWalk(start,goal,boxes,radius);
  if (!path.length) {failed.push([room.id,radius,start.x]);continue;}
  assert.deepEqual(path[0],start);
  assert.deepEqual(path.at(-1),goal);
  count++;
}
console.log(count,'routes',failed.length,'blocked',failed.slice(0,8));
assert.equal(failed.length,0);
const wall={minX:-1,maxX:1,minZ:1,maxZ:2,tag:'wall'};
const origin={x:0,z:0};
assert.equal(boom(origin,0,1,[wall],false),0);
assert.equal(boom(origin,0,-1,[wall],false),2.6);
assert.equal(planWalk(origin,{x:0,z:1.5},[wall],.3).length,0);
assert.equal(planWalk(origin,{x:0,z:1.5},[{...wall,tag:'slider:test'}],.3).length,2);
