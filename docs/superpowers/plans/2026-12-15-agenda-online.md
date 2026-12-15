# Agenda online com sinal via Pix — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Real online booking for Samara Veras: clients pick a free slot and reserve it with a 50% Pix deposit; Samara manages the week in a password-protected area.

**Architecture:** Static pages on the existing Netlify site (repo `Ed-dev26/catalogo-samara-veras`, auto-deploy from `main`) talk to a Supabase project. Public pages read only non-personal tables and call two `SECURITY DEFINER` functions (`ocupados`, `criar_reserva`); all personal data sits behind RLS for the single authenticated user (Samara). Pure logic (slots, money, Pix BR Code) lives in small ES modules shared by both pages and unit-tested with `node --test`.

**Tech Stack:** Vanilla HTML/CSS/ES modules, `@supabase/supabase-js@2` (ESM from `https://esm.sh/@supabase/supabase-js@2`), `qrcode-generator` (vendored, MIT), PostgreSQL 16 locally for SQL tests (`/usr/lib/postgresql/16/bin`), Playwright (preinstalled) for page tests, Node 22.

**Spec:** `docs/superpowers/specs/2026-12-15-agenda-online-design.md`

## Global Constraints

- Language of all UI copy: Brazilian Portuguese. Visual identity copied from `agenda-demo/index.html` (gold `--btn`, `--ouro-metal`, `--ouro-txt:#8F6614`, Cormorant Garamond + Jost).
- Procedures (id, nome, preço em centavos, duração min), exactly: `limpeza` Limpeza de pele 12000/90 · `microag` Microagulhamento 25000/90 · `drenagem` Drenagem linfática 11000/60 · `revit` Revitalização facial 15000/60 · `detoxf` Detox facial 13000/60 · `flacidez` Tratamento para flacidez 15000/60 · `detoxl` Detox localizado 11000/60 · `dermap` Dermaplaning 12000/45 · `peeling` Peeling químico 18000/45 · `eletro` Eletroterapia 12000/45 · `hidra` Hidra Gloss lips 15000/45.
- Deposit = 50% of price; remainder paid on the day; **Pix only**.
- Pending hold: 30 min. Lunch 12:00–13:00. Slot step 30 min. Minimum notice 60 min. Booking window: 4 weeks from today.
- Time zone: America/Fortaleza; in JS use fixed offset `-03:00` (Brazil has no DST).
- Statuses: `aguardando_pix`, `confirmado`, `concluido`, `faltou`, `cancelado`, `expirado`.
- No injectable procedures anywhere.
- WhatsApp number for links: `5598991849022`.
- Secrets never in the repo or chat: only the Supabase **anon** key and URL go in `js/config.js` (they are public by design).

## Review Focus

1. **Two clients booking the same slot at the same moment** → exactly one succeeds; the other sees "Esse horário acabou de ser reservado" and fresh slots. (Task 3: `test_concorrencia`.)
2. **Someone spamming fake reservations to block the agenda** → max 2 `aguardando_pix` per WhatsApp number; a third is refused with `LIMITE_PENDENTES`. (Task 3: `test_limite_pendentes`.)
3. **Client phone set to another time zone** → slots and the saved time are the same Maranhão wall-clock time. (Task 1: `slotIso` test.)
4. **Name with accents / long name in the Pix payload** → payload stays valid: name normalized to ASCII upper case, ≤25 chars; city ≤15. (Task 2 tests.)
5. **Anonymous visitor querying `reservas` directly with the public key** → gets zero rows / permission error; never names or phones. (Task 3: `test_rls_anon`.)

---

## File structure (repo root = `/home/user/catalogo-samara-veras`)

```
js/config.js          public settings (Supabase URL/anon key, Pix key/name/city, WhatsApp)
js/agenda-core.js     pure: money, durations, slot math, ISO helpers
js/pix.js             pure: CRC16 + Pix BR Code payload
js/api.js             thin Supabase wrappers used by both pages
css/agenda.css        shared styles (from agenda-demo)
vendor/qrcode.js      qrcode-generator (vendored)
agendar/index.html    client booking page
admin/index.html      Samara's area
supabase/001_schema.sql  tables + seed
supabase/002_funcoes.sql functions ocupados / criar_reserva
supabase/003_rls.sql     RLS + grants
tests/core.test.mjs   tests/pix.test.mjs   tests/db/run.sh   tests/db/test_reservas.sql
tests/e2e/agendar.spec.mjs  tests/e2e/admin.spec.mjs   (Playwright, Supabase mocked with page.route)
.github/workflows/keepalive.yml
package.json          {"type":"module","scripts":{"test":"node --test tests/*.test.mjs","test:db":"bash tests/db/run.sh","test:e2e":"node tests/e2e/run.mjs"}}
```

---

### Task 1: Core logic module

**Files:** Create `package.json`, `js/agenda-core.js`, `tests/core.test.mjs`

**Interfaces — Produces (all named exports):**
- `brl(centavos: number) => string` — `brl(12000) === 'R$ 120,00'`
- `sinal(centavos: number) => number` — `Math.round(centavos/2)`
- `durTxt(min: number) => string` — 90→`'1h30'`, 60→`'1h'`, 45→`'45 min'`
- `toMin('09:30') => 570`, `hm(570) => '09:30'`
- `slotIso(data: 'YYYY-MM-DD', min: number) => string` — `slotIso('2026-12-22',600) === '2026-12-22T10:00:00-03:00'`
- `hojeBR(now?: Date) => {data:'YYYY-MM-DD', min:number}` — current Maranhão date/minute regardless of the device time zone
- `freeSlots({data, dur, horarios, folgas, ocupados, config, now}) => number[]` — minutes of day; `horarios` = array `{dia_semana, ativo, inicio:'HH:MM', fim:'HH:MM'}`; `folgas` = `['YYYY-MM-DD']`; `ocupados` = `[{inicio: ISO, fim: ISO}]`; `config` = `{passo_min:30, antecedencia_min:60, almoco_ini:'12:00', almoco_fim:'13:00', semanas_abertas:4}`.

- [ ] **Step 1: Write failing tests** in `tests/core.test.mjs` (node:test + assert) covering exactly:
  - `brl(12000)==='R$ 120,00'`, `brl(6000)==='R$ 60,00'`, `sinal(12000)===6000`
  - `durTxt(90)==='1h30'`, `durTxt(60)==='1h'`, `durTxt(45)==='45 min'`
  - `slotIso('2026-12-22',600)==='2026-12-22T10:00:00-03:00'`
  - `hojeBR(new Date('2026-12-22T02:30:00Z'))` → `{data:'2026-12-21', min:23*60+30}` (UTC date already 22nd, Maranhão still 21st)
  - freeSlots, Tuesday `2026-12-22`, horário 09:00–18:00, dur 90, no bookings, `now` = `2026-12-21T12:00:00-03:00` → `[540,570,600,630,780,810,840,870,900,930,960,990]` (no slot overlapping 12:00–13:00; last start 16:30)
  - same with `ocupados:[{inicio:'2026-12-22T10:00:00-03:00',fim:'2026-12-22T11:30:00-03:00'}]` → `[780,810,840,870,900,930,960,990]`
  - `folgas:['2026-12-22']` → `[]`; `ativo:false` for weekday 2 → `[]`
  - same-day with `now` = `2026-12-22T09:10:00-03:00` → first slot is 630 (≥ 09:10+60 rounded up to step)
  - date more than `semanas_abertas*7` days after today → `[]`; date before today → `[]`
- [ ] **Step 2:** `npm test` → FAIL (module missing).
- [ ] **Step 3:** Implement `js/agenda-core.js`. Weekday of a date string: `new Date(data+'T12:00:00-03:00').getUTCDay()` (independent of device zone). Busy intervals = ocupados (converted to minutes of that day) + lunch.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `"agenda: lógica de horários e valores"`.

### Task 2: Pix BR Code

**Files:** Create `js/pix.js`, `tests/pix.test.mjs`; vendor `vendor/qrcode.js` (`npm pack qrcode-generator` → copy `qrcode.js`, keep its MIT header).

**Interfaces — Produces:**
- `crc16(str: string) => string` — CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), 4 upper-case hex chars
- `pixPayload({chave, nome, cidade, valorCentavos, txid}) => string` — EMV "copia e cola"

- [ ] **Step 1: Failing tests:**
  - `crc16('123456789') === '29B1'` (standard check value)
  - payload starts with `'000201'`; contains `'0014BR.GOV.BCB.PIX'`; contains `'5303986'`, `'5802BR'`; `valorCentavos:6000` → contains `'540560.00'`
  - `nome:'Samara Veras Estética Avançada Ltda Muito Longo'` → field 59 value is ASCII upper case without accents, length ≤ 25
  - `cidade:'Vargem Grande'` → `'6013VARGEM GRANDE'`
  - `txid` defaults to `'***'`; given `'R1A2B3'` → `'62100506R1A2B3'`
  - last 4 chars equal `crc16(payloadWithout4LastChars)`, and payload contains `'6304'` right before them
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement. Each field = id(2) + len(2, zero-padded) + value. Order: 00, 26{00,01}, 52 `0000`, 53 `986`, 54 amount (`(c/100).toFixed(2)`), 58 `BR`, 59, 60, 62{05 txid}, 63 CRC. Normalization: `normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/[^A-Z0-9 ]/g,'')`. txid: alphanumeric only, max 25.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `"agenda: código Pix copia e cola"`.

### Task 3: Database (schema, functions, security) with local tests

**Files:** Create `supabase/001_schema.sql`, `supabase/002_funcoes.sql`, `supabase/003_rls.sql`, `tests/db/run.sh`, `tests/db/test_reservas.sql`

**Interfaces — Produces:**
- Tables: `procedimentos(id text pk, nome text, preco_centavos int, duracao_min int, ativo bool default true, ordem int)`; `horarios_trabalho(dia_semana smallint pk 0..6, ativo bool, inicio time, fim time)`; `folgas(data date pk)`; `config(id int pk check(id=1), hold_min int 30, passo_min int 30, antecedencia_min int 60, almoco_ini time '12:00', almoco_fim time '13:00', semanas_abertas int 4)`; `reservas(id uuid pk default gen_random_uuid(), procedimento_id text fk, inicio timestamptz, fim timestamptz, nome text, whatsapp text, valor_centavos int, sinal_centavos int, status text check in the 6 statuses default 'aguardando_pix', criada_em timestamptz default now(), atualizada_em timestamptz default now())`.
- Seed: the 11 procedures (Global Constraints, `ordem` in that order); horários seg–sex 09:00–18:00 ativo, sáb 08:00–13:00 ativo, dom inativo; config row.
- `ocupados(de date, ate date) returns table(inicio timestamptz, fim timestamptz)` — rows with status `confirmado`/`concluido`, or `aguardando_pix` with `criada_em > now() - hold_min`.
- `criar_reserva(p_procedimento text, p_inicio timestamptz, p_nome text, p_whatsapp text) returns table(id uuid, sinal_centavos int, expira_em timestamptz)` — raises with message exactly one of: `DADOS_INVALIDOS` (nome trimmed 2–80 chars; whatsapp digits only 10–13), `PROCEDIMENTO_INVALIDO`, `FORA_DO_EXPEDIENTE` (weekday inactive, folga, outside inicio/fim, overlaps lunch, not on step grid, < antecedência, beyond window), `HORARIO_INDISPONIVEL`, `LIMITE_PENDENTES` (≥2 live `aguardando_pix` for same whatsapp). Serializes with `pg_advisory_xact_lock(hashtext(p_inicio::date::text))`. All date logic `AT TIME ZONE 'America/Fortaleza'`. `SECURITY DEFINER SET search_path = public`.
- RLS: enable on all tables. `anon`: `select` on procedimentos/horarios_trabalho/folgas/config only; `execute` on the two functions; **no** access to `reservas`. `authenticated`: full access to all tables.

- [ ] **Step 1:** `tests/db/run.sh`: initdb a throwaway cluster in `$(mktemp -d)` on port 54329, create roles `anon` and `authenticated` (NOLOGIN), apply the 3 migration files then `test_reservas.sql` with `psql -v ON_ERROR_STOP=1`, stop the cluster. Print `DB TESTS OK` at the end.
- [ ] **Step 2: Failing tests** in `test_reservas.sql` (DO blocks; `now()` is fixed by testing far-future dates on a known weekday, e.g. Tuesday 2027-01-05, with `antecedencia` irrelevant; for the window rule temporarily `update config set semanas_abertas=200` and reset):
  - `test_ok`: booking limpeza 2027-01-05 09:00 returns sinal 6000 and `expira_em ≈ now()+30min`
  - `test_sobreposicao`: then 09:30 same day → `HORARIO_INDISPONIVEL`; 10:30 → OK
  - `test_almoco`: 11:30 with dur 90 → `FORA_DO_EXPEDIENTE`
  - `test_folga`: insert folga 2027-01-06, booking that day → `FORA_DO_EXPEDIENTE`
  - `test_domingo`: Sunday 2027-01-10 → `FORA_DO_EXPEDIENTE`
  - `test_grade`: 09:15 → `FORA_DO_EXPEDIENTE`
  - `test_expirado`: update a pending reservation's `criada_em` to `now()-interval '31 min'`; `ocupados` no longer returns it and the same slot books OK
  - `test_limite_pendentes`: third pending for same whatsapp → `LIMITE_PENDENTES`
  - `test_dados`: nome `'A'` or whatsapp `'123'` → `DADOS_INVALIDOS`
  - `test_concorrencia`: insert same slot twice in one transaction via the function → second raises `HORARIO_INDISPONIVEL`
  - `test_rls_anon`: `set role anon; select count(*) from reservas` → raises permission error (assert in EXCEPTION block); `select count(*) from procedimentos` = 11; `reset role`
- [ ] **Step 3:** `npm run test:db` → FAIL.
- [ ] **Step 4:** Write the three migration files.
- [ ] **Step 5:** `npm run test:db` → `DB TESTS OK`.
- [ ] **Step 6:** Commit `"agenda: banco de dados com regras e segurança"`.

### Task 4: Shared config, API wrapper and styles

**Files:** Create `js/config.js`, `js/api.js`, `css/agenda.css`

**Interfaces — Produces:**
- `config.js` exports `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `PIX = {chave, nome, cidade:'Vargem Grande'}`, `WHATSAPP='5598991849022'`, `POLITICA` (draft: "Remarcações com até 24h de antecedência. Em caso de falta sem aviso, o sinal não é devolvido." — marked `// TODO Samara confirmar` until she approves). Placeholders `'__PREENCHER__'` until Task 8.
- `api.js` (imports supabase-js from esm.sh and config):
  - `carregarPublico(de: string, ate: string) => Promise<{procedimentos, horarios, folgas, config, ocupados}>`
  - `criarReserva({procedimento, inicio, nome, whatsapp}) => Promise<{id, sinal_centavos, expira_em}>`; on error throws `Error(code)` where code is the SQL message (`HORARIO_INDISPONIVEL` etc.)
  - `entrar(email, senha)`, `sair()`, `sessao() => Promise<object|null>`
  - `listarReservas(de, ate) => Promise<Reserva[]>` (statuses except `cancelado`,`expirado`)
  - `mudarStatus(id, status)`, `salvarHorario(dia_semana, {ativo, inicio, fim})`, `addFolga(data)`, `removerFolga(data)`
  - `exportarCsv(de, ate) => Promise<string>` — header `data;hora;procedimento;nome;whatsapp;valor;sinal;status`, `;` separator, values in R$ with comma decimals
- `agenda.css`: the `<style>` of `agenda-demo/index.html`, moved as is.

- [ ] **Step 1:** Write the three files (no tests here; exercised by Tasks 5–6 e2e with mocked network).
- [ ] **Step 2:** `node -e "import('./js/agenda-core.js')"` and `npm test` still PASS.
- [ ] **Step 3:** Commit `"agenda: configuração e acesso ao banco"`.

### Task 5: Client page `/agendar`

**Files:** Create `agendar/index.html`, `tests/e2e/run.mjs`, `tests/e2e/agendar.spec.mjs`

**Interfaces — Consumes:** Task 1 functions, Task 2 `pixPayload`, `vendor/qrcode.js`, Task 4 `carregarPublico`, `criarReserva`, `POLITICA`, `PIX`, `WHATSAPP`.

Behavior = demo client view, plus: `?p=<id>` preselects and scrolls to step 2; after `criarReserva` shows QR (from `pixPayload` with `valorCentavos = sinal_centavos`, `txid` = first 8 alnum chars of reservation id upper-case), copia-e-cola, countdown to `expira_em`, policy text above the reserve button, privacy line "Seus dados são usados só para o agendamento." under the form, "Já paguei · enviar comprovante" = `https://wa.me/5598991849022?text=` + encoded "Olá, Samara! Fiz a reserva de {procedimento} para {dd/mm} às {HH:MM}. Segue o comprovante do sinal de {R$}. Nome: {nome}." Error `HORARIO_INDISPONIVEL` → toast "Esse horário acabou de ser reservado. Escolha outro." + reload slots; `LIMITE_PENDENTES` → "Você já tem reservas aguardando pagamento. Fale com a Samara pelo WhatsApp."; network failure → "Não foi possível conectar. Tente de novo."

- [ ] **Step 1:** `tests/e2e/run.mjs`: serves repo root with a tiny `node:http` static server on a free port, runs each `*.spec.mjs` with Playwright chromium (viewport 390×844), and serves supabase-js from the real `esm.sh` (allowed through the network). `config.js` switches `SUPABASE_URL` to `location.origin + '/fake-supabase'` when the page URL has `?test=1`; the runner answers that prefix with `page.route` fixtures (REST tables, `rpc/ocupados`, `rpc/criar_reserva`, `auth/v1/token`). If `esm.sh` is blocked, vendor `@supabase/supabase-js` ESM bundle into `vendor/` instead.
- [ ] **Step 2: Failing tests** `agendar.spec.mjs`:
  - opening `/agendar/?p=limpeza&test=1` shows "Limpeza de pele" selected and step 2 unlocked
  - choosing day + slot + nome "Ana Teste" + whatsapp "98991234567" enables "Reservar"; clicking sends RPC `criar_reserva` with `p_inicio` ending `-03:00`
  - after success: a `<canvas>` or `<img>` QR exists; copia-e-cola text ends with its own `crc16`; summary shows "R$ 60,00"
  - WhatsApp link `href` starts with `https://wa.me/5598991849022?text=` and decodes to contain "Limpeza de pele"
  - RPC mocked to fail with `HORARIO_INDISPONIVEL` → toast text matches and slot list refetched (second `ocupados` call observed)
  - no page errors in any test
- [ ] **Step 3:** `npm run test:e2e` → FAIL.
- [ ] **Step 4:** Build `agendar/index.html` from the demo's client view, replacing local state with the API.
- [ ] **Step 5:** `npm run test:e2e` → PASS.
- [ ] **Step 6:** Commit `"agenda: página de agendamento da cliente"`.

### Task 6: Samara's area `/admin`

**Files:** Create `admin/index.html`, `tests/e2e/admin.spec.mjs`

**Interfaces — Consumes:** Task 1 helpers, Task 4 `entrar/sair/sessao/listarReservas/mudarStatus/salvarHorario/addFolga/removerFolga/exportarCsv`.

Behavior = demo Samara view, plus: login screen (e-mail + senha, error "E-mail ou senha incorretos"); "Sair"; refresh every 60 s and on tab focus; pending entries older than 30 min shown as expired (not drawn); "Exportar planilha" downloads `reservas-YYYY-MM-DD.csv` for the visible week; actions exactly as demo (Confirmar Pix do sinal / Cancelar e liberar / Atendido · restante pago (Pix) / Marcar falta / Desfazer). `<meta name="robots" content="noindex">`.

- [ ] **Step 1: Failing tests** `admin.spec.mjs` (auth endpoints mocked):
  - without session shows login; wrong password mock → error text
  - with session mock and 3 fixture reservations, grid shows 3 `.ev` elements with the right classes
  - clicking a pending one → "Confirmar Pix do sinal" sends PATCH with `status=confirmado`
  - toggling Sunday on sends upsert to `horarios_trabalho` with `dia_semana=0, ativo=true`
  - "Exportar planilha" produces a download whose first line is `data;hora;procedimento;nome;whatsapp;valor;sinal;status`
- [ ] **Step 2:** `npm run test:e2e` → FAIL.
- [ ] **Step 3:** Build `admin/index.html`.
- [ ] **Step 4:** `npm run test:e2e` → PASS.
- [ ] **Step 5:** Commit `"agenda: área da Samara"`.

### Task 7: Catalog link, cleanup and keep-alive

**Files:** Modify `/home/user/catalogo-samara/index.html` (catalog source; outside repo) then rebuild with `python3 /tmp/claude-0/s/748074698584/scratchpad/build.py` (if the scratchpad was cleared, recreate the build as described in the project notes: static `img/` refs → data URIs, template `img/${X}.jpg` → `${IMG[X]}`, inject `const IMG` after first `<script>\n`) and copy to repo `index.html`. Delete repo `agenda-demo/` and `.github/workflows/pages.yml`. Create `.github/workflows/keepalive.yml`.

- [ ] **Step 1:** In the catalog sheet footer, "Agendar este" `href` becomes `/agendar/?p=${p.id}` (same tab); add a secondary small link "Dúvidas? Fale no WhatsApp" with the existing `wa(...)` message. Header/hero "Agendar" buttons → `/agendar/`.
- [ ] **Step 2:** Rebuild; Playwright check on the built file: 11 cards, sheet "Agendar este" href for limpeza is `/agendar/?p=limpeza`, no page errors.
- [ ] **Step 3:** `keepalive.yml`: `on: schedule: - cron: '17 9 * * *'` + `workflow_dispatch`; one job `curl -fsS "$URL/rest/v1/procedimentos?select=id&limit=1" -H "apikey: $KEY"` with URL/KEY from `js/config.js` values (public anon key; write them inline in Task 8).
- [ ] **Step 4:** Commit `"catálogo: botão agendar abre a agenda; limpeza da demonstração"` — **do not push** until Task 8 is live (the button would point to a page without a database).

### Task 8: Provisioning and launch (needs user/Samara inputs)

**Prerequisites from the user (spec §8):** account owner decided; Supabase project created in region South America (São Paulo) and its project ref; Supabase personal access token via the secure credential form for host `api.supabase.com`; network allowance for `<ref>.supabase.co`; Pix key + name; Samara's login e-mail; policy text confirmed.

- [ ] **Step 1:** Apply `001`, `002`, `003` via `POST https://api.supabase.com/v1/projects/<ref>/database/query` (body `{"query": "<file contents>"}`); then `select count(*) from procedimentos` → 11.
- [ ] **Step 2:** Get anon key from `GET /v1/projects/<ref>/api-keys`; fill `js/config.js` (URL, anon key, PIX, POLITICA final) and `keepalive.yml`.
- [ ] **Step 3:** Auth: `PATCH /v1/projects/<ref>/config/auth` with `{"disable_signup": true}`; create Samara's user (dashboard "Authentication → Add user" by the user if the API path is unavailable); she sets her own password.
- [ ] **Step 4:** Live smoke test against the real project from this session: `criar_reserva` for a slot 3+ weeks ahead with nome "TESTE CLAUDE" → OK; anon `select` on `reservas` → denied; then delete that row with the token (`database/query`).
- [ ] **Step 5:** Push `main` (Tasks 1–7 commits). Wait for Netlify; ask the user to open `/agendar/` and `/admin/` on the phone and to make one real test booking + confirm it in the admin, then cancel it.
- [ ] **Step 6:** Ask the user to turn off GitHub Pages in repo Settings → Pages (the workflow file is already gone). Update the project memory note.
