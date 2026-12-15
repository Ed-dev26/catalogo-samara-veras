import assert from 'node:assert/strict';
import { fakeSupabase } from './fake.mjs';
import { crc16 } from '../../js/pix.js';

async function escolherHorario(page) {
  await page.locator('.day:not([disabled])').first().click();
  await page.locator('.slot').first().click();
  await page.fill('#nome', 'Ana Teste');
  await page.fill('#tel', '98991234567');
}

export const tests = [
  ['?p= pré-seleciona o procedimento', async ({ page, BASE }) => {
    await fakeSupabase(page);
    await page.goto(BASE + '/agendar/?p=limpeza&test=1');
    await page.locator('.proc.on').waitFor();
    assert.match(await page.locator('.proc.on').innerText(), /Limpeza de pele/);
    assert.equal(await page.locator('#s2').evaluate(e => e.classList.contains('lock')), false);
  }],
  ['reservar envia horário com fuso -03:00', async ({ page, BASE }) => {
    const f = await fakeSupabase(page);
    await page.goto(BASE + '/agendar/?p=limpeza&test=1');
    await escolherHorario(page);
    const slot = await page.locator('.slot.on').innerText();
    assert.equal(await page.locator('#reservar').isEnabled(), true);
    await page.click('#reservar');
    await page.locator('#copiaecola').waitFor();
    const rpc = f.log.find(r => r.path === '/rest/v1/rpc/criar_reserva');
    const b = JSON.parse(rpc.body);
    assert.match(b.p_inicio, new RegExp('T' + slot + ':00-03:00$'));
    assert.equal(b.p_procedimento, 'limpeza'); assert.equal(b.p_whatsapp, '98991234567');
  }],
  ['depois de reservar mostra QR, copia e cola e sinal', async ({ page, BASE }) => {
    await fakeSupabase(page);
    await page.goto(BASE + '/agendar/?p=limpeza&test=1');
    await escolherHorario(page); await page.click('#reservar');
    await page.locator('.qr img').waitFor();
    const code = (await page.locator('#copiaecola').innerText()).trim();
    assert.equal(code.slice(-4), crc16(code.slice(0, -4)));
    assert.ok(code.includes('540560.00')); assert.ok(code.includes('01701e4c-87e7-4a4d-a040-ec31e1d9efcd')); assert.ok(code.includes('05083F2A9C1D'));
    assert.match(await page.locator('#pagto').innerText(), /R\$\s?60,00/);
    assert.equal(await page.locator('#reservar').isVisible(), false);
  }],
  ['link do WhatsApp com o resumo', async ({ page, BASE }) => {
    await fakeSupabase(page);
    await page.goto(BASE + '/agendar/?p=limpeza&test=1');
    await escolherHorario(page); await page.click('#reservar');
    const href = await page.locator('#paguei').getAttribute('href');
    assert.ok(href.startsWith('https://wa.me/5598991849022?text='));
    const txt = decodeURIComponent(href.split('?text=')[1]);
    assert.match(txt, /Limpeza de pele/); assert.match(txt, /Nome: Ana Teste/); assert.match(txt, /R\$\s?60,00/);
  }],
  ['horário tomado: aviso e recarrega horários', async ({ page, BASE }) => {
    const f = await fakeSupabase(page, { criar: 'HORARIO_INDISPONIVEL' });
    await page.goto(BASE + '/agendar/?p=limpeza&test=1');
    await escolherHorario(page);
    const antes = f.log.filter(r => r.path === '/rest/v1/rpc/ocupados').length;
    await page.click('#reservar');
    await page.locator('#toast.on').waitFor();
    assert.match(await page.locator('#toast').innerText(), /Esse horário acabou de ser reservado/);
    await page.waitForFunction(() => true);
    await page.waitForTimeout(200);
    assert.ok(f.log.filter(r => r.path === '/rest/v1/rpc/ocupados').length > antes);
    assert.equal(await page.locator('#copiaecola').count(), 0);
  }],
  ['limite de pendentes: mensagem própria', async ({ page, BASE }) => {
    await fakeSupabase(page, { criar: 'LIMITE_PENDENTES' });
    await page.goto(BASE + '/agendar/?p=limpeza&test=1');
    await escolherHorario(page); await page.click('#reservar');
    await page.locator('#toast.on').waitFor();
    assert.match(await page.locator('#toast').innerText(), /já tem reservas aguardando pagamento/);
  }],
  ['política e aviso de privacidade aparecem', async ({ page, BASE }) => {
    await fakeSupabase(page);
    await page.goto(BASE + '/agendar/?p=limpeza&test=1');
    await escolherHorario(page);
    assert.match(await page.locator('.politica').innerText(), /Remarcações/);
    assert.match(await page.locator('.priv').innerText(), /Seus dados são usados só para o agendamento/);
  }],
  ['horário ocupado não aparece', async ({ page, BASE }) => {
    // descobre o primeiro dia livre, depois ocupa 09:00–10:30 nele
    await fakeSupabase(page);
    await page.goto(BASE + '/agendar/?p=limpeza&test=1');
    const dia = await page.locator('.day:not([disabled])').first().getAttribute('data-d');
    await page.unrouteAll(); await fakeSupabase(page, { ocupados: [{ inicio: dia + 'T09:00:00-03:00', fim: dia + 'T10:30:00-03:00' }] });
    await page.reload();
    await page.locator(`.day[data-d="${dia}"]`).click();
    const slots = await page.locator('.slot').allInnerTexts();
    assert.ok(!slots.includes('09:00') && !slots.includes('10:00'), slots.join(','));
  }],
];
