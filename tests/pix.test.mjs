import test from 'node:test';
import assert from 'node:assert/strict';
import { crc16, pixPayload } from '../js/pix.js';

const K = '01701e4c-87e7-4a4d-a040-ec31e1d9efcd';
const campo = (p, id) => { // lê campos de topo EMV
  for (let i = 0; i < p.length;) { const k = p.slice(i, i + 2), n = +p.slice(i + 2, i + 4); if (k === id) return p.slice(i + 4, i + 4 + n); i += 4 + n; }
};

test('crc16 valor de checagem', () => assert.equal(crc16('123456789'), '29B1'));
test('campos fixos e valor', () => {
  const p = pixPayload({ chave:K, nome:'Samara Veras', cidade:'Vargem Grande', valorCentavos:6000 });
  assert.ok(p.startsWith('000201')); assert.ok(p.includes('0014BR.GOV.BCB.PIX'));
  assert.ok(p.includes('5303986')); assert.ok(p.includes('5802BR')); assert.ok(p.includes('540560.00'));
});
test('nome com acento e longo', () => {
  const v = campo(pixPayload({ chave:K, nome:'Samara Veras Estética Avançada Ltda Muito Longo', cidade:'Vargem Grande' }), '59');
  assert.match(v, /^[A-Z0-9 ]+$/); assert.ok(v.length <= 25); assert.ok(v.startsWith('SAMARA VERAS ESTETICA'));
});
test('cidade', () => assert.ok(pixPayload({ chave:K, nome:'x', cidade:'Vargem Grande' }).includes('6013VARGEM GRANDE')));
test('txid', () => {
  assert.ok(pixPayload({ chave:K, nome:'x', cidade:'y' }).includes('62070503***'));
  assert.ok(pixPayload({ chave:K, nome:'x', cidade:'y', txid:'R1A2B3' }).includes('62100506R1A2B3'));
});
test('crc no fim', () => {
  const p = pixPayload({ chave:K, nome:'Samara Veras', cidade:'Vargem Grande', valorCentavos:6000, txid:'AB12' });
  assert.equal(p.slice(-8, -4), '6304'); assert.equal(p.slice(-4), crc16(p.slice(0, -4)));
});
test('mesmo código do cartão impresso', () => {
  assert.equal(pixPayload({ chave:K, nome:'Samara Veras', cidade:'Vargem Grande' }),
    '00020126580014BR.GOV.BCB.PIX013601701e4c-87e7-4a4d-a040-ec31e1d9efcd5204000053039865802BR5912SAMARA VERAS6013VARGEM GRANDE62070503***6304CC6E');
});
test('QR gerado pela biblioteca local', async () => {
  const { default: qrcode } = await import('../vendor/qrcode.mjs');
  const q = qrcode(0, 'M'); q.addData(pixPayload({ chave:K, nome:'Samara Veras', cidade:'Vargem Grande', valorCentavos:6000 })); q.make();
  assert.ok(q.getModuleCount() >= 25);
});
