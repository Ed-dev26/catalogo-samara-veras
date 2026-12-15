import test from 'node:test';
import assert from 'node:assert/strict';
import { brl, sinal, durTxt, toMin, hm, slotIso, hojeBR, freeSlots } from '../js/agenda-core.js';

const H = [0,1,2,3,4,5,6].map(d => ({ dia_semana:d, ativo:d>=1&&d<=5, inicio:'09:00', fim:'18:00' }));
const C = { passo_min:30, antecedencia_min:60, almoco_ini:'12:00', almoco_fim:'13:00', semanas_abertas:4 };
const base = { data:'2026-12-22', dur:90, horarios:H, folgas:[], ocupados:[], config:C, now:new Date('2026-12-21T12:00:00-03:00') };
const ALL = [540,570,600,630,780,810,840,870,900,930,960,990];

test('dinheiro', () => {
  assert.equal(brl(12000), 'R$ 120,00');
  assert.equal(brl(6000), 'R$ 60,00');
  assert.equal(sinal(12000), 6000);
});
test('duração', () => {
  assert.equal(durTxt(90), '1h30'); assert.equal(durTxt(60), '1h'); assert.equal(durTxt(45), '45 min');
  assert.equal(toMin('09:30'), 570); assert.equal(hm(570), '09:30');
});
test('slotIso com fuso do Maranhão', () => {
  assert.equal(slotIso('2026-12-22', 600), '2026-12-22T10:00:00-03:00');
});
test('hojeBR independe do fuso do aparelho', () => {
  assert.deepEqual(hojeBR(new Date('2026-12-22T02:30:00Z')), { data:'2026-12-21', min:23*60+30 });
});
test('freeSlots dia livre evita almoço', () => {
  assert.deepEqual(freeSlots(base), ALL);
});
test('freeSlots com horário ocupado', () => {
  assert.deepEqual(freeSlots({ ...base, ocupados:[{inicio:'2026-12-22T10:00:00-03:00', fim:'2026-12-22T11:30:00-03:00'}] }), ALL.slice(4));
});
test('folga e dia inativo', () => {
  assert.deepEqual(freeSlots({ ...base, folgas:['2026-12-22'] }), []);
  assert.deepEqual(freeSlots({ ...base, horarios:H.map(h => h.dia_semana===2 ? { ...h, ativo:false } : h) }), []);
});
test('mesmo dia respeita antecedência', () => {
  assert.equal(freeSlots({ ...base, now:new Date('2026-12-22T09:10:00-03:00') })[0], 630);
});
test('fora da janela ou no passado', () => {
  assert.deepEqual(freeSlots({ ...base, data:'2027-01-26' }), []);
  assert.deepEqual(freeSlots({ ...base, data:'2026-12-18' }), []);
});
