// Lógica pura da agenda (sem rede, sem DOM). Fuso fixo do Maranhão: -03:00, sem horário de verão.
export const brl = c => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const sinal = c => Math.round(c / 2);
export const durTxt = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
export const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
export const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const slotIso = (data, min) => `${data}T${hm(min)}:00-03:00`;
export const diaSemana = data => new Date(data + 'T12:00:00-03:00').getUTCDay();
export const addDias = (data, n) => new Date(Date.parse(data + 'T12:00:00-03:00') + n * 864e5 - 3 * 36e5).toISOString().slice(0, 10);

export function hojeBR(now = new Date()) {
  const br = new Date(now.getTime() - 3 * 36e5);
  return { data: br.toISOString().slice(0, 10), min: br.getUTCHours() * 60 + br.getUTCMinutes() };
}

// minutos do dia (no Maranhão) de um instante ISO, relativo à data dada
function minDoDia(iso, data) {
  return Math.round((Date.parse(iso) - Date.parse(data + 'T00:00:00-03:00')) / 6e4);
}

export function freeSlots({ data, dur, horarios, folgas, ocupados, config, now = new Date() }) {
  const hoje = hojeBR(now);
  if (data < hoje.data || data > addDias(hoje.data, config.semanas_abertas * 7)) return [];
  if (folgas.includes(data)) return [];
  const h = horarios.find(x => x.dia_semana === diaSemana(data));
  if (!h || !h.ativo) return [];
  const ini = toMin(h.inicio), fim = toMin(h.fim), passo = config.passo_min;
  const busy = ocupados.map(o => [minDoDia(o.inicio, data), minDoDia(o.fim, data)]);
  busy.push([toMin(config.almoco_ini), toMin(config.almoco_fim)]);
  const minimo = data === hoje.data ? hoje.min + config.antecedencia_min : -Infinity;
  const out = [];
  for (let s = ini; s + dur <= fim; s += passo) {
    if (s < minimo) continue;
    if (busy.some(([a, b]) => s < b && s + dur > a)) continue;
    out.push(s);
  }
  return out;
}
