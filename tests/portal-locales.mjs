// Run with node --experimental-strip-types tests/portal-locales.mjs (Node 22.6+).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { patientPhone, explicitCountry, phoneCountry, displayPhone } from '../frontend/lib/phone.ts';
import { viCore } from '../frontend/lib/vi-core.ts';
import { viClinic } from '../frontend/lib/vi-clinic.ts';
import { fr } from '../frontend/lib/fr.ts';
import { es } from '../frontend/lib/es.ts';
import { zh } from '../frontend/lib/zh.ts';
import { ROOM_NAMES, searchRooms } from '../frontend/lib/clinic2d-data.ts';

const source = readFileSync(new URL('../frontend/lib/i18n.tsx', import.meta.url), 'utf8');
const english = source.split('const en = {')[1].split('} as const;')[0];
const entries = [...english.matchAll(/^\s*"([\w.]+)":\s*("(?:[^"\\]|\\.)*")/gm)];
assert.ok(entries.length > 800);
const slots = text => (text.match(/\{\w+\}/g) ?? []).sort();
for (const [locale, dictionary] of Object.entries({ vi: { ...viCore, ...viClinic }, fr, es, zh })) {
  assert.equal(Object.keys(dictionary).length, entries.length);
  for (const [, key, raw] of entries) {
    assert.ok(dictionary[key]?.trim(), locale + ': ' + key);
    assert.deepEqual(slots(dictionary[key]), slots(JSON.parse(raw)), locale + ': ' + key);
  }
}
assert.equal(Object.keys(ROOM_NAMES).length, 48);
for (const [code, names] of Object.entries(ROOM_NAMES)) {
  for (const name of Object.values(names)) {
    assert.equal(searchRooms(name, 'all', 'all')[0]?.code, code, name);
  }
}
assert.equal(searchRooms('不存在的科室', 'all', 'all').length, 0);
assert.equal(patientPhone('+91 (12345) 67890', 'IN'), '1234567890');
assert.equal(patientPhone('01234567890', 'IN'), '');
assert.equal(patientPhone('+84 912345678', 'IN'), '');
for (const input of ['0912 345 678', '912345678', '+84 912345678', '0084912345678']) {
  assert.equal(patientPhone(input, 'VN'), '+84912345678');
}
assert.equal(patientPhone('0212345678', 'VN'), '');
assert.equal(phoneCountry('+84912345678'), 'VN');
assert.equal(displayPhone('+84912345678', true), '+84 •••• 5678');
assert.equal(displayPhone('9000000000'), '+91 9000000000');
assert.equal(patientPhone('+1 212 555 0123', 'CA'), '+12125550123');
const regions = [{code:'VN',dial:'+84'}, {code:'US',dial:'+1'}, {code:'CA',dial:'+1'}];
assert.equal(explicitCountry('+84 912 345 678', regions), 'VN');
assert.equal(explicitCountry('8491234567', regions), undefined);
assert.equal(explicitCountry('+1 212', regions), undefined);
console.log('PASS: locale placeholders and national phone boundaries');
