// Pix "copia e cola" (BR Code EMV) — padrão do Banco Central.
export function crc16(s) {
  let c = 0xFFFF;
  for (const b of new TextEncoder().encode(s)) {
    c ^= b << 8;
    for (let i = 0; i < 8; i++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xFFFF;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
const f = (id, v) => id + String(v.length).padStart(2, '0') + v;
const ascii = (s, max) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, max).trim();

export function pixPayload({ chave, nome, cidade, valorCentavos, txid }) {
  const id = (txid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  let p = f('00', '01') + f('26', f('00', 'BR.GOV.BCB.PIX') + f('01', chave)) + f('52', '0000') + f('53', '986');
  if (valorCentavos) p += f('54', (valorCentavos / 100).toFixed(2));
  p += f('58', 'BR') + f('59', ascii(nome, 25)) + f('60', ascii(cidade, 15)) + f('62', f('05', id)) + '6304';
  return p + crc16(p);
}
