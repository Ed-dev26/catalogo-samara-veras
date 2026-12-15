// Configurações públicas da agenda. A chave "anon" do Supabase é pública por natureza:
// a segurança vem das regras do banco (RLS), não do segredo desta chave.
const TESTE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('test');

export const SUPABASE_URL = TESTE ? location.origin + '/fake-supabase' : 'https://xeyyprjnqsfyahudaass.supabase.co';
export const SUPABASE_ANON_KEY = TESTE ? 'chave-de-teste' : 'sb_publishable_3pBTlm4U2l8IiNiUtOVDOg_MEXH0F7u';

export const PIX = { chave: '01701e4c-87e7-4a4d-a040-ec31e1d9efcd', nome: 'Samara Veras', cidade: 'Vargem Grande' };
export const WHATSAPP = '5598991849022';
// Política aprovada em 15/12/2026
export const POLITICA = 'Remarcações com até 24h de antecedência. Em caso de falta sem aviso, o sinal não é devolvido.';
