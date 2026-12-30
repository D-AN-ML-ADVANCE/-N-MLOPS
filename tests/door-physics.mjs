// node tests/door-physics.mjs after installing the frontend dependencies
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const ts = createRequire(new URL('../frontend/package.json', import.meta.url))('typescript');
const source = readFileSync(new URL('../frontend/app/clinic-2d/clinic3d/doorPhysics.ts', import.meta.url), 'utf8');
const js = ts.transpile(source, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 });
const {makeDoor, stepDoor} = await import('data:text/javascript,' + encodeURIComponent(js));

for (const vertical of [false, true]) for (const side of [-1, 1]) {
  const door = makeDoor({id: 'p102', x: 0, z: 0, vertical}, .45);
  const [a,b] = door.leaves;
  const gap = () => vertical ? b.minZ - a.maxZ : b.minX - a.maxX;
  const pos = (depth, cross = 0) => vertical ? {x:depth*side,z:cross} : {x:cross,z:depth*side};
  const tick = (p, preview = 'auto', reduced = false) => stepDoor(door,p,.05,preview,reduced);
  assert.equal(gap(),0);
  assert.equal(tick(pos(1.6)),false);
  assert.equal(tick(pos(1.49)),true);
  assert.ok(gap() > 0 && gap() < .6);
  for (let i=0;i<12;i++) tick(pos(.8));
  assert.equal(gap(),.9);
  for (let i=0;i<150;i++) assert.equal(tick(pos(0,.56),'closed'),false);
  assert.equal(gap(),.9);
  assert.equal(tick(pos(2)),true);
  assert.equal(gap(),.9);
  for(let i=0;i<13;i++) tick(pos(2));
  const closing = gap();
  assert.ok(closing > 0 && closing < .9);
  tick(pos(.45),'closed');
  assert.ok(gap() > closing);
  assert.equal(tick(pos(1.25),'closed',true),false);
  assert.equal(gap(),0);
  assert.equal(tick(pos(1.25),'open',true),false);
  assert.equal(gap(),.9);
  for(let i=0;i<24;i++) tick(pos(3));
  assert.equal(gap(),0);
  assert.equal(tick(pos(3)),false);
}
console.log('Door sensors, leaf geometry, hold, re-open and idle OK: both axes, both directions');

for (const vertical of [false, true]) for (const side of [-1, 1]) {
  const door = makeDoor({id: 'p702', x: 0, z: 0, vertical}, .45);
  const [a,b] = door.leaves;
  const gap = () => vertical ? b.minZ - a.maxZ : b.minX - a.maxX;
  const tick = (depth, mode = 'auto', reduced = false) => stepDoor(door,
    vertical ? {x: depth * side, z: 0} : {x: 0, z: depth * side}, .05, mode, reduced);
  assert.equal(door.rolling, true);
  assert.equal(tick(2), false);
  for (let i = 0; i < 31; i++) {
    assert.equal(tick(1), true);
    assert.ok(door.progress > 0 && door.progress < 1);
    assert.equal(gap(), 0);
  }
  assert.equal(tick(1), false);
  assert.equal(gap(), .9);
  assert.equal(tick(2), true);
  assert.equal(gap(), .9);
  assert.equal(tick(1, 'closed'), true);
  assert.equal(gap(), 0);
  assert.equal(tick(.4, 'closed'), false);
  assert.equal(gap(), .9);
  assert.equal(tick(1, 'closed', true), false);
  assert.equal(gap(), 0);
  assert.equal(tick(2, 'open', true), false);
  assert.equal(gap(), .9);
  for (let i = 0; i < 50; i++) tick(3);
  assert.equal(door.progress, 0);
  assert.equal(tick(3), false);
}
console.log('P702 shutter clearance, controls and safety sensor OK');
