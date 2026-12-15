-- Agenda online Samara Veras — tabelas e dados iniciais
create table procedimentos (
  id text primary key,
  nome text not null,
  preco_centavos int not null check (preco_centavos > 0),
  duracao_min int not null check (duracao_min > 0),
  ativo boolean not null default true,
  ordem int not null default 0
);
create table horarios_trabalho (
  dia_semana smallint primary key check (dia_semana between 0 and 6),
  ativo boolean not null default false,
  inicio time not null default '09:00',
  fim time not null default '18:00',
  check (fim > inicio)
);
create table folgas (data date primary key);
create table config (
  id int primary key default 1 check (id = 1),
  hold_min int not null default 30,
  passo_min int not null default 30,
  antecedencia_min int not null default 60,
  almoco_ini time not null default '12:00',
  almoco_fim time not null default '13:00',
  semanas_abertas int not null default 4
);
create table reservas (
  id uuid primary key default gen_random_uuid(),
  procedimento_id text not null references procedimentos(id),
  inicio timestamptz not null,
  fim timestamptz not null,
  nome text not null,
  whatsapp text not null,
  valor_centavos int not null,
  sinal_centavos int not null,
  status text not null default 'aguardando_pix'
    check (status in ('aguardando_pix','confirmado','concluido','faltou','cancelado','expirado')),
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now()
);
create index reservas_inicio_idx on reservas (inicio);
create index reservas_whatsapp_idx on reservas (whatsapp);

create function tocar_atualizada_em() returns trigger language plpgsql as $$
begin new.atualizada_em := now(); return new; end $$;
create trigger reservas_atualizada_em before update on reservas for each row execute function tocar_atualizada_em();

insert into procedimentos (id, nome, preco_centavos, duracao_min, ordem) values
  ('limpeza',  'Limpeza de pele',          12000, 90,  1),
  ('microag',  'Microagulhamento',         25000, 90,  2),
  ('drenagem', 'Drenagem linfática',       11000, 60,  3),
  ('revit',    'Revitalização facial',     15000, 60,  4),
  ('detoxf',   'Detox facial',             13000, 60,  5),
  ('flacidez', 'Tratamento para flacidez', 15000, 60,  6),
  ('detoxl',   'Detox localizado',         11000, 60,  7),
  ('dermap',   'Dermaplaning',             12000, 45,  8),
  ('peeling',  'Peeling químico',          18000, 45,  9),
  ('eletro',   'Eletroterapia',            12000, 45, 10),
  ('hidra',    'Hidra Gloss lips',         15000, 45, 11);
insert into horarios_trabalho (dia_semana, ativo, inicio, fim) values
  (0, false, '09:00', '18:00'),
  (1, true,  '09:00', '18:00'), (2, true, '09:00', '18:00'), (3, true, '09:00', '18:00'),
  (4, true,  '09:00', '18:00'), (5, true, '09:00', '18:00'),
  (6, true,  '08:00', '13:00');
insert into config (id) values (1);
