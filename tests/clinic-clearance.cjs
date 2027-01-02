// Run: node tests/clinic-clearance.cjs (requires frontend dependencies)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../frontend');
const ts = require(require.resolve('typescript', { paths: [root] }));
const modules = new Map();
function load(name, base = path.join(root, 'app/clinic-2d/clinic3d')) {
  const file = (name.startsWith('@/') ? path.join(root, name.slice(2)) : path.resolve(base, name)) + '.ts';
  if (!modules.has(file)) {
    const exports = {};
    modules.set(file, exports);
    const js = ts.transpile(fs.readFileSync(file, 'utf8'), {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
    });
    new Function('exports', 'require', js)(exports, id => load(id, path.dirname(file)));
  }
  return modules.get(file);
}

const { CLINIC_ROOMS: rooms, FORECOURT } = load('@/lib/clinic2d-data');
const { buildColliders, toWorld, S } = load('./sceneSpec');
const walls = buildColliders(rooms).filter(b => b.tag.startsWith('wall:'));
assert(walls.length > 0);
for (const id of Object.keys(FORECOURT)) assert(rooms.some(r => r.id === id), `Missing ${id}`);
const { buildAllFurniture, furnitureColliders } = load('./furnitureSpec');
const furniture = buildAllFurniture(rooms);
const seats = furniture.filter(item => item.doorSeat);
assert.equal(seats.length, 90);
for (const room of rooms.filter(r => !FORECOURT[r.id])) {
  const pair = seats.filter(item => item.roomId === room.id);
  assert.deepEqual(pair.map(s => s.doorSeat), [1,2], room.id);
  assert(pair.every(s => s.collider && s.kind === 'waiting_chair'));
  assert(Math.hypot(pair[0].cx-pair[1].cx, pair[0].cz-pair[1].cz) >= pair[0].w);
}
const objects = furnitureColliders(furniture);
const radius = .34;
const errors = [];
// Include wall thickness only where an actual ground-level wall faces the aisle.
function face(room, axis, edge, direction, from, to) {
  const horizontal = axis === 'x';
  const point = at => horizontal ? toWorld(edge, at) : toWorld(at, edge);
  const cross = horizontal ? 'X' : 'Z', along = horizontal ? 'Z' : 'X';
  let value = point(from)[axis === 'x' ? 'x' : 'z'];
  for (const wall of walls) {
    if (!wall.tag.startsWith(`wall:${room.id}:`) ||
        wall['max' + along] <= point(from)[along.toLowerCase()] ||
        wall['min' + along] >= point(to)[along.toLowerCase()]) continue;
    value = direction > 0 ? Math.max(value, wall['max' + cross]) : Math.min(value, wall['min' + cross]);
  }
  return value;
}
// The lift core and the two gardens occupy former empty room slots.
// Sweep the aisles around all three rather than walking through their interiors.
const footprints = rooms.concat([[532,312],[532,186],[657,438]].map(([x,y],i)=>({id:'court'+i,rect:{x,y,w:80,h:80}})));
let minimum = Infinity, aisles = 0;
for (const [axis, width, along, length] of [['x','w','y','h'], ['y','h','x','w']]) {
  const start = r => r.rect[axis];
  const end = r => start(r) + r.rect[width];
  const low = r => r.rect[along];
  const high = r => low(r) + r.rect[length];
  for (const a of footprints) for (const b of footprints) {
    if (a === b || start(a) > start(b)) continue;
    const from = Math.max(low(a), low(b)), to = Math.min(high(a), high(b));
    if (from >= to) continue;
    const gap = face(b, axis, start(b), -1, from, to) - face(a, axis, end(a), 1, from, to);
    minimum = Math.min(minimum, gap);
    const label = `${a.id}/${b.id} (${axis})`;
    if (gap < 2 - 1e-9) errors.push(`${label}: ${gap.toFixed(3)} m gap`);
    // Distant pairs count for spacing but do not bound a single aisle.
    if (footprints.some(c => start(c) >= end(a) && end(c) <= start(b) && low(c) < to && high(c) > from)) continue;
    aisles++;
    // Sweep both expanded footprints continuously over the shared frontage.
    const point = (cross, at) => axis === 'x' ? toWorld(cross, at) : toWorld(at, cross);
    for (const side of [-1, 1]) {
      const cross = (end(a) + start(b)) / 2 + side * (radius + .10) / S;
      const p = point(cross, from), q = point(cross, to);
      const hit = [...walls,...objects].find(w => Math.min(p.x,q.x) < w.maxX + radius && Math.max(p.x,q.x) > w.minX - radius &&
        Math.min(p.z,q.z) < w.maxZ + radius && Math.max(p.z,q.z) > w.minZ - radius);
      if (hit) errors.push(`${label}: lane ${side} blocked by ${hit.tag}`);
    }
  }
}
assert(aisles > 0);
console.log(`${aisles} aisles, minimum clear gap ${minimum.toFixed(3)} m`);

const { MAIN_ORIGIN_PX, ER_ORIGIN_PX } = load('./sceneSpec');
const { planWalk } = load('./walkPlanner');
const { arrival, atCheckpoint, checkpointRadius } = load('./walkSpace');
for (const {id} of rooms) {
  const p=arrival(id), r=checkpointRadius(id);
  assert(atCheckpoint(id,p), id);
  assert(atCheckpoint(id,{...p,x:p.x+r-.001}), id);
  assert(!atCheckpoint(id,{...p,z:p.z+r+.001}), id);
  for(const other of rooms) if(id!==other.id) assert(!atCheckpoint(id,arrival(other.id)),id+' vs '+other.id);
}
assert(!atCheckpoint('invalid',{x:0,z:0}));
console.log('48 checkpoint boundaries and 2256 other-room exclusions OK');
const entrances = [MAIN_ORIGIN_PX, ER_ORIGIN_PX].map(p => toWorld(p.x, p.y));
// Match cameraRig's spawn exclusions. The planner ignores sliding leaves.
const fixtures = objects.filter(b => !entrances.some(p =>
  b.minX < p.x + .35 && b.maxX > p.x - .35 && b.minZ < p.z + .35 && b.maxZ > p.z - .35));
const boxes = [...walls, ...fixtures];
const {stops,core}=load('./levels');
assert(!planWalk(entrances[0],core,boxes,radius).length);
for(const origin of entrances) for(const stop of stops) assert(planWalk(origin,stop,boxes,radius).length);
assert.equal(furniture.filter(o=>o.garden).length,4);
const { wards, wingPath, wingStep, inside }=load('./wards');
// Probe entire upper hallways, including the two transverse routes around
// the lift. Two 68 cm avatars each travel their own lane in opposite directions.
{
const {aisles,solids,slab}=load('./wards');
const edges=[slab.x-slab.w/2+.1,...[...aisles].sort((a,b)=>a-b).flatMap(x=>[x-8,x-1.42,x+1.42,x+8]),slab.x+slab.w/2-.1];
const {seats,seatWidth,itemsFor,bedOffsets}=load('./wards');
assert.equal(seats.length,7);
assert.equal(solids.filter(b=>b.tag==='bench').length,36*7); // floors share blockers
for(const w of wards){
  for(const dz of seats){
    assert(Math.abs(dz)+seatWidth/2<w.depth/2);
    assert(Math.abs(dz)-seatWidth/2>.4);
    for(const other of seats)if(other!==dz)assert(Math.abs(other-dz)>seatWidth);
  }
  const beds=itemsFor(w).filter(id=>id.startsWith('bed'));
  assert.equal(beds.length,w.kind==='dorm'?2:['imaging','rest','consult'].includes(w.kind)?1:0);
  for(const z of bedOffsets(w.kind))assert(Math.abs(z)+1.01<2.4);
}
console.log('Upper seats',wards.length*seats.length,'beds',wards.flatMap(w=>bedOffsets(w.kind)).length);
const passages=[];
for(let i=0;i<edges.length;i+=2){
  const a=edges[i], b=edges[i+1];
  for(const [start,end] of [[-14.4,-2.01],[2.01,23]])passages.push([a,b,start,end,false]);
}
for(const [a,b] of [[-4.5,-2],[2,4.5]])passages.push([a,b,-27.4,30.2,true]);
for(const [a,b,start,end,cross] of passages){
  assert(b-a>=2.13);
  for(const box of solids){
    const [x,y,z,t]=cross?[box.minZ-core.z,box.maxZ-core.z,box.minX-core.x,box.maxX-core.x]:[box.minX-core.x,box.maxX-core.x,box.minZ-core.z,box.maxZ-core.z];
    assert(x>=b-1e-6||y<=a+1e-6||z>=end-1e-6||t<=start+1e-6,JSON.stringify({a,b,box}));
  }
  for(const dir of [-1,1]){
    const lane=(a+b)/2+.48*dir;
    const from=dir===1?start+.4:end-.4,delta=dir*(end-start-.8);
    const pos={x:core.x+(cross?from:lane),z:core.z+(cross?lane:from)};
    const out=wingStep(2,pos,cross?delta:0,cross?0:delta);
    assert(Math.abs(Math.hypot(out.x-pos.x,out.z-pos.z)-Math.abs(delta))<.001);
  }
}
console.log('Upper aisles',passages.length,'minimum',Math.min(...passages.map(([a,b])=>b-a)).toFixed(2));
}
assert.equal(new Set(wards.map(w=>w.code)).size,72);
for(const ward of wards){
  const {floor,code,side}=ward;
  let pos={...stops[0],x:core.x+load('./wards').aisles[0]};
  function follow(dest,open='',enter=false){
    const route=wingPath(pos,dest,open,enter);
    assert(route.length,code);
    for(const p of route.slice(1)){
      pos=wingStep(floor,pos,p.x-pos.x,p.z-pos.z,open);
      assert(Math.hypot(pos.x-p.x,pos.z-p.z)<.01,code);
    }
  }
  follow(ward);
  for(const key of ['', (floor===2?'C':'B')+code.slice(1)]){
    const end=wingStep(floor,pos,side*6,0,key);
    assert.equal(inside(floor,end.x,end.z),'',code);
  }
  follow(ward,code,true);
  assert.equal(inside(floor,pos.x,pos.z),code);
  follow(ward,code);
  assert.equal(inside(floor,pos.x,pos.z),'');
  follow(undefined);
}
console.log('72 upper rooms, shutters and return paths OK');
let reached = 0;
for (const [index, origin] of entrances.entries()) {
  for (const { id } of rooms) {
    const goal = arrival(id);
    const route = goal && planWalk(origin, goal, boxes, radius);
    const last = route?.at(-1);
    if (!last || last.x !== goal.x || last.z !== goal.z) {
      errors.push(`${index ? 'ER' : 'Main'} cannot reach ${id}`);
    } else reached++;
  }
}
console.log(`${reached}/${rooms.length * entrances.length} arrivals reached`);
const { sampleCatalog } = load('../sampleCatalog');
let legs=0;
for (const language of ['vi','en','fr','es','hi','zh']) {
  const {routes}=sampleCatalog(language);
  assert.equal(new Set(routes.map(r=>r.title)).size,16);
  for (const route of routes) {
    let start=entrances[0];
    for(const step of route.steps){
      assert(step.note && step.role && !step.note.includes('undefined'));
      if(language!=='vi') continue;
      const end=arrival(step.roomId);
      assert(end && planWalk(start,end,boxes,radius).length,route.id+' → '+step.roomId);
      start=end;
      legs++;
    }
  }
}
console.log('All 16 sample routes, six locales, '+legs+' legs OK');
assert.equal(errors.length, 0, errors.join('\n'));
