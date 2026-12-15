// Supabase falso para os testes de página (responde em /fake-supabase/...).
const PROCS = [['limpeza','Limpeza de pele',12000,90],['microag','Microagulhamento',25000,90],['drenagem','Drenagem linfática',11000,60],
  ['revit','Revitalização facial',15000,60],['detoxf','Detox facial',13000,60],['flacidez','Tratamento para flacidez',15000,60],
  ['detoxl','Detox localizado',11000,60],['dermap','Dermaplaning',12000,45],['peeling','Peeling químico',18000,45],
  ['eletro','Eletroterapia',12000,45],['hidra','Hidra Gloss lips',15000,45]]
  .map(([id, nome, preco_centavos, duracao_min], i) => ({ id, nome, preco_centavos, duracao_min, ativo: true, ordem: i + 1 }));
const HORARIOS = [0,1,2,3,4,5,6].map(d => ({ dia_semana: d, ativo: d >= 1 && d <= 6, inicio: d === 6 ? '08:00:00' : '09:00:00', fim: d === 6 ? '13:00:00' : '18:00:00' }));
const CONFIG = { id: 1, hold_min: 30, passo_min: 30, antecedencia_min: 60, almoco_ini: '12:00:00', almoco_fim: '13:00:00', semanas_abertas: 4 };
const SESSAO = { access_token: 'tok', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r',
  user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'samara@exemplo.com' } };

export async function fakeSupabase(page, opts = {}) {
  const log = [];
  const st = { reservas: opts.reservas || [], criar: opts.criar || 'ok', senhaOk: opts.senhaOk ?? true };
  await page.route('**/fake-supabase/**', async route => {
    const req = route.request(); const u = new URL(req.url()); const path = u.pathname.replace(/^\/fake-supabase/, '');
    const body = req.postData(); log.push({ method: req.method(), path, query: u.search, body });
    const json = (status, data) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    const obj = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    if (path === '/rest/v1/procedimentos') return json(200, PROCS);
    if (path === '/rest/v1/horarios_trabalho') return req.method() === 'GET' ? json(200, HORARIOS) : json(201, []);
    if (path === '/rest/v1/folgas') return json(req.method() === 'GET' ? 200 : 201, req.method() === 'GET' ? (opts.folgas || []) : []);
    if (path === '/rest/v1/config') return json(200, obj ? CONFIG : [CONFIG]);
    if (path === '/rest/v1/rpc/ocupados') return json(200, opts.ocupados || []);
    if (path === '/rest/v1/rpc/criar_reserva') {
      if (st.criar === 'ok') return json(200, [{ id: '3f2a9c1d-0000-4000-8000-000000000001', sinal_centavos: 6000, expira_em: new Date(Date.now() + 30 * 60000).toISOString() }]);
      return json(400, { code: 'P0001', message: st.criar, details: null, hint: null });
    }
    if (path === '/rest/v1/reservas') return req.method() === 'GET' ? json(200, st.reservas) : json(200, []);
    if (path === '/auth/v1/token') return st.senhaOk ? json(200, SESSAO) : json(400, { error: 'invalid_grant', error_description: 'Invalid login credentials', code: 'invalid_credentials', msg: 'Invalid login credentials' });
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204 });
    if (path === '/auth/v1/user') return json(200, SESSAO.user);
    return json(404, { message: 'fake: rota desconhecida ' + path });
  });
  return { log, st, SESSAO };
}
