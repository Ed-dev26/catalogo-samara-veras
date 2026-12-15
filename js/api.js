// Acesso ao banco (Supabase) usado pela página da cliente e pela área da Samara.
import { createClient } from '../vendor/supabase.mjs';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { slotIso, addDias, hojeBR, hm } from './agenda-core.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, storageKey: 'samara-agenda-auth' } });

const CODIGOS = ['DADOS_INVALIDOS', 'PROCEDIMENTO_INVALIDO', 'FORA_DO_EXPEDIENTE', 'HORARIO_INDISPONIVEL', 'LIMITE_PENDENTES'];
function falha(error) {
  const m = String(error?.message || '');
  const c = CODIGOS.find(x => m.includes(x));
  throw new Error(c || (/fetch|network|Failed/i.test(m) ? 'REDE' : 'ERRO'));
}
async function q(p) { const { data, error } = await p; if (error) falha(error); return data; }

export async function carregarPublico(de, ate) {
  const [procedimentos, horarios, folgas, config, ocupados] = await Promise.all([
    q(sb.from('procedimentos').select('*').eq('ativo', true).order('ordem')),
    q(sb.from('horarios_trabalho').select('*')),
    q(sb.from('folgas').select('data')),
    q(sb.from('config').select('*').eq('id', 1).single()),
    q(sb.rpc('ocupados', { de, ate })),
  ]);
  return { procedimentos, horarios: horarios.map(h => ({ ...h, inicio: h.inicio.slice(0, 5), fim: h.fim.slice(0, 5) })),
    folgas: folgas.map(f => f.data), config: { ...config, almoco_ini: config.almoco_ini.slice(0, 5), almoco_fim: config.almoco_fim.slice(0, 5) }, ocupados };
}

export async function criarReserva({ procedimento, inicio, nome, whatsapp }) {
  let r;
  try { r = await sb.rpc('criar_reserva', { p_procedimento: procedimento, p_inicio: inicio, p_nome: nome, p_whatsapp: whatsapp }); }
  catch (e) { falha(e); }
  if (r.error) falha(r.error);
  return Array.isArray(r.data) ? r.data[0] : r.data;
}

export async function entrar(email, senha) {
  const { error } = await sb.auth.signInWithPassword({ email, password: senha });
  if (error) throw new Error(/fetch|network/i.test(error.message) ? 'REDE' : 'LOGIN');
}
export async function sair() { await sb.auth.signOut(); }
export async function sessao() { const { data } = await sb.auth.getSession(); return data.session || null; }

export async function listarReservas(de, ate) {
  return q(sb.from('reservas').select('*')
    .gte('inicio', slotIso(de, 0)).lt('inicio', slotIso(addDias(ate, 1), 0))
    .not('status', 'in', '(cancelado,expirado)').order('inicio'));
}
export const mudarStatus = (id, status) => q(sb.from('reservas').update({ status }).eq('id', id));
export const salvarHorario = (dia_semana, { ativo, inicio, fim }) => q(sb.from('horarios_trabalho').upsert({ dia_semana, ativo, inicio, fim }));
export const addFolga = data => q(sb.from('folgas').upsert({ data }));
export const removerFolga = data => q(sb.from('folgas').delete().eq('data', data));

const reais = c => (c / 100).toFixed(2).replace('.', ',');
export async function exportarCsv(de, ate) {
  const [rs, ps] = await Promise.all([listarReservas(de, ate), q(sb.from('procedimentos').select('id,nome'))]);
  const nome = id => ps.find(p => p.id === id)?.nome || id;
  // sem ; quebras ou aspas, e sem começar com = + - @ (o Excel trataria como fórmula)
  const limpa = s => String(s).replace(/[;\r\n"]/g, ' ').replace(/^[=+\-@\t]/, "'$&");
  const linhas = rs.map(r => {
    const l = hojeBR(new Date(r.inicio)); const [a, m, d] = l.data.split('-');
    return [`${d}/${m}/${a}`, hm(l.min), limpa(nome(r.procedimento_id)), limpa(r.nome), r.whatsapp, reais(r.valor_centavos), reais(r.sinal_centavos), r.status].join(';');
  });
  return ['data;hora;procedimento;nome;whatsapp;valor;sinal;status', ...linhas].join('\r\n');
}
