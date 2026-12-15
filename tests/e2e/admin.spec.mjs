import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fakeSupabase } from './fake.mjs';
import { hojeBR, addDias, diaSemana } from '../../js/agenda-core.js';

const hoje = hojeBR().data;
const seg = addDias(hoje, -((diaSemana(hoje) + 6) % 7));
const iso = (d, h) => `${d}T${h}:00-03:00`;
const R = (id, d, h, h2, proc, nome, status, criada = new Date().toISOString()) =>
  ({ id, procedimento_id: proc, inicio: iso(d, h), fim: iso(d, h2), nome, whatsapp: '98991234567', valor_centavos: 12000, sinal_centavos: 6000, status, criada_em: criada });
const FIX = [
  R('r1', addDias(seg, 1), '09:00', '10:30', 'limpeza', 'Ana Paula', 'aguardando_pix'),
  R('r2', addDias(seg, 2), '14:00', '15:00', 'drenagem', 'Bianca', 'confirmado'),
  R('r3', addDias(seg, 3), '10:00', '10:45', 'dermap', 'Carla', 'concluido'),
  R('r4', addDias(seg, 4), '10:00', '10:45', 'dermap', 'Duda', 'aguardando_pix', new Date(Date.now() - 31 * 60000).toISOString()),
];
async function login(page, BASE, opts = {}) {
  const f = await fakeSupabase(page, { reservas: FIX, ...opts });
  await page.goto(BASE + '/admin/?test=1');
  await page.fill('#email', 'samara@exemplo.com'); await page.fill('#senha', 'segredo');
  await page.click('#entrar');
  return f;
}

export const tests = [
  ['sem sessão mostra o login', async ({ page, BASE }) => {
    await fakeSupabase(page);
    await page.goto(BASE + '/admin/?test=1');
    await page.locator('#email').waitFor();
    assert.equal(await page.locator('#app').isVisible(), false);
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex');
  }],
  ['senha errada mostra erro', async ({ page, BASE }) => {
    await login(page, BASE, { senhaOk: false });
    await page.waitForFunction(() => document.querySelector('#loginErr').textContent.length > 0);
    assert.equal(await page.locator('#loginErr').innerText(), 'E-mail ou senha incorretos');
  }],
  ['semana mostra as reservas (pendente vencida some)', async ({ page, BASE }) => {
    await login(page, BASE);
    await page.locator('.ev').first().waitFor();
    assert.equal(await page.locator('.ev').count(), 3);
    assert.equal(await page.locator('.ev.pendente').count(), 1);
    assert.equal(await page.locator('.ev.confirmado').count(), 1);
    assert.equal(await page.locator('.ev.concluido').count(), 1);
  }],
  ['confirmar Pix do sinal envia PATCH', async ({ page, BASE }) => {
    const f = await login(page, BASE);
    await page.locator('.ev.pendente').click();
    await page.getByText('Confirmar Pix do sinal').click();
    await page.waitForTimeout(300);
    const r = f.log.find(x => x.method === 'PATCH' && x.path === '/rest/v1/reservas');
    assert.ok(r, 'sem PATCH'); assert.match(r.query, /id=eq\.r1/); assert.equal(JSON.parse(r.body).status, 'confirmado');
  }],
  ['ligar domingo salva o horário', async ({ page, BASE }) => {
    const f = await login(page, BASE);
    await page.locator('[data-s=horarios]').click();
    await page.locator('[data-w="0"] [data-k=on]').click();
    await page.waitForTimeout(300);
    const r = f.log.find(x => x.method === 'POST' && x.path === '/rest/v1/horarios_trabalho');
    assert.ok(r, 'sem upsert'); const b = JSON.parse(r.body); const o = Array.isArray(b) ? b[0] : b;
    assert.equal(o.dia_semana, 0); assert.equal(o.ativo, true);
  }],
  ['exportar planilha baixa CSV', async ({ page, BASE }) => {
    await login(page, BASE);
    await page.locator('.ev').first().waitFor();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportar')]);
    assert.match(dl.suggestedFilename(), /^reservas-\d{4}-\d{2}-\d{2}\.csv$/);
    const txt = (await readFile(await dl.path(), 'utf8')).replace(/^﻿/, '');
    assert.equal(txt.split('\r\n')[0], 'data;hora;procedimento;nome;whatsapp;valor;sinal;status');
    assert.match(txt, /Limpeza de pele;Ana Paula;98991234567;120,00;60,00;aguardando_pix/);
  }],
  ['CSV não deixa nome virar fórmula no Excel', async ({ page, BASE }) => {
    await login(page, BASE, { reservas: [R('x1', addDias(seg, 1), '09:00', '10:30', 'limpeza', '=HYPERLINK("http://x")', 'confirmado')] });
    await page.locator('.ev').first().waitFor();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportar')]);
    const linha = (await readFile(await dl.path(), 'utf8')).split('\r\n')[1].split(';');
    assert.ok(!/^[=+\-@]/.test(linha[3]), linha[3]);
  }],
  ['cancelar reserva confirmada libera o horário', async ({ page, BASE }) => {
    const f = await login(page, BASE);
    await page.locator('.ev.confirmado').click();
    await page.getByText('Cancelar e liberar').click();
    await page.waitForTimeout(300);
    const r = f.log.find(x => x.method === 'PATCH' && x.path === '/rest/v1/reservas');
    assert.ok(r, 'sem PATCH'); assert.match(r.query, /id=eq\.r2/); assert.equal(JSON.parse(r.body).status, 'cancelado');
    assert.equal(await page.locator('.ev.confirmado').count(), 0);
  }],
  ['sair volta ao login', async ({ page, BASE }) => {
    await login(page, BASE);
    await page.locator('.ev').first().waitFor();
    await page.click('#sair');
    await page.locator('#email').waitFor();
  }],
];
