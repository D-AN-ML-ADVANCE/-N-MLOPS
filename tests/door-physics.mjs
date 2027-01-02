// node tests/door-physics.mjs after installing the frontend dependencies
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const ts = createRequire(new URL('../frontend/package.json', import.meta.url))('typescript');
const source = readFileSync(new URL('../frontend/app/clinic-2d/clinic3d/doorPhysics.ts', import.meta.url), 'utf8');
const js = ts.transpile(source, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 });
const {makeDoor, stepDoor} = await import('data:text/javascript,' + encodeURIComponent(js));

for (const id of ['p102', 'p702']) for (const vertical of [false, true]) for (const side of [-1, 1]) {
  const inward = vertical ? {x: side, y: 0} : {x: 0, y: side};
  const door = makeDoor({id, x: 4, z: -2, vertical, inward}, .45);
  const [a,b] = door.leaves;
  const gap = () => vertical ? b.minZ - a.maxZ : b.minX - a.maxX;
  const tick = (depth, mode = 'auto', allowed = true, reduced = false, cross = 0) => stepDoor(door, {
    x: 4 + (vertical ? side * depth : cross), z: -2 + (vertical ? cross : side * depth),
  }, .05, mode, reduced, allowed);
  assert.equal(door.rolling, true);
  for (const depth of [-1.4, -.4, 0]) {
    assert.equal(tick(depth), false);
    assert.equal(tick(depth, 'open', false, true), false);
    assert.equal(door.progress, 0);
  }
  for (let i = 0; i < 31; i++) {
    assert.equal(tick(-2, 'open'), true);
    assert.ok(door.progress > 0 && door.progress < 1);
    assert.equal(gap(), 0);
  }
  assert.equal(tick(-2, 'open'), false);
  assert.ok(Math.abs(gap() - .9) < 1e-10);
  assert.equal(tick(0, 'closed', false), false);
  assert.equal(door.progress, 1);
  assert.equal(tick(-1, 'open', false), true);
  assert.equal(gap(), 0);
  assert.equal(tick(-.4, 'closed', false), true);
  assert.equal(door.progress, 1 - 2 / 32);
  assert.equal(tick(-1, 'closed', false, true), false);
  assert.equal(door.progress, 0);
  assert.equal(tick(.4, 'closed', false, true, 1), false);
  assert.equal(door.progress, 0);
  assert.equal(tick(.4, 'closed', false, true), false);
  assert.equal(door.progress, 1);
  assert.equal(tick(-.25, 'closed', false), false);
  assert.equal(door.progress, 1);
  for (let i = 0; i < 32; i++) tick(-1);
  assert.equal(door.progress, 0);
  assert.equal(tick(-1), false);
}
console.log('Rolling shutters: explicit access, clearance, revocation, safe egress and idle OK');
