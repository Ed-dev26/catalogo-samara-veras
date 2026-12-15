-- Datas relativas a hoje, para o teste não envelhecer.
update config set semanas_abertas = 200;
create function t_dia(dow int) returns date language sql as $$
  select d::date from generate_series(current_date + 10, current_date + 16, '1 day') d where extract(dow from d) = dow $$;
create function t_slot(d date, h text) returns timestamptz language sql as $$
  select (d::text || ' ' || h)::timestamp at time zone 'America/Fortaleza' $$;
create function t_erro(sql text) returns text language plpgsql as $$
begin execute sql; return 'SEM_ERRO'; exception when others then return sqlerrm; end $$;
create function t_eq(a text, b text, nome text) returns void language plpgsql as $$
begin if a is distinct from b then raise exception '% falhou: obtido %, esperado %', nome, a, b; end if; end $$;

do $$ declare r record; ter date := t_dia(2); begin  -- test_ok
  select * into r from criar_reserva('limpeza', t_slot(ter,'09:00'), 'Ana Teste', '98991234567');
  perform t_eq(r.sinal_centavos::text, '6000', 'test_ok sinal');
  if abs(extract(epoch from r.expira_em - (now() + interval '30 min'))) > 5 then raise exception 'test_ok expira_em'; end if;
end $$;
do $$ declare ter date := t_dia(2); begin  -- test_sobreposicao
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','limpeza',t_slot(ter,'09:30'),'Bia','98990000001')), 'HORARIO_INDISPONIVEL', 'test_sobreposicao');
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','limpeza',t_slot(ter,'10:30'),'Bia','98990000001')), 'SEM_ERRO', 'test_sobreposicao 10:30');
end $$;
do $$ declare ter date := t_dia(2); begin  -- test_almoco
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','limpeza',t_slot(ter,'11:30'),'Bia','98990000002')), 'FORA_DO_EXPEDIENTE', 'test_almoco');
end $$;
do $$ declare qua date := t_dia(3); begin  -- test_folga
  insert into folgas values (qua);
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','limpeza',t_slot(qua,'09:00'),'Bia','98990000003')), 'FORA_DO_EXPEDIENTE', 'test_folga');
end $$;
do $$ begin  -- test_domingo
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','limpeza',t_slot(t_dia(0),'09:00'),'Bia','98990000004')), 'FORA_DO_EXPEDIENTE', 'test_domingo');
end $$;
do $$ declare ter date := t_dia(2); begin  -- test_grade e fim do expediente
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','limpeza',t_slot(ter,'14:15'),'Bia','98990000005')), 'FORA_DO_EXPEDIENTE', 'test_grade');
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','limpeza',t_slot(ter,'17:00'),'Bia','98990000005')), 'FORA_DO_EXPEDIENTE', 'test_fim_expediente');
end $$;
do $$ declare ter date := t_dia(2); n int; begin  -- test_expirado
  perform criar_reserva('dermap', t_slot(ter,'16:00'), 'Cris', '98990000006');
  update reservas set criada_em = now() - interval '31 min' where whatsapp = '98990000006';
  select count(*) into n from ocupados(ter, ter) o where o.inicio = t_slot(ter,'16:00');
  perform t_eq(n::text, '0', 'test_expirado ocupados');
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','dermap',t_slot(ter,'16:00'),'Duda','98990000007')), 'SEM_ERRO', 'test_expirado nova');
end $$;
do $$ declare qui date := t_dia(4); begin  -- test_limite_pendentes
  perform criar_reserva('dermap', t_slot(qui,'09:00'), 'Eva', '98990000008');
  perform criar_reserva('dermap', t_slot(qui,'10:00'), 'Eva', '98990000008');
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','dermap',t_slot(qui,'11:00'),'Eva','98990000008')), 'LIMITE_PENDENTES', 'test_limite_pendentes');
end $$;
do $$ declare qui date := t_dia(4); begin  -- test_dados e procedimento
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','dermap',t_slot(qui,'14:00'),'A','98990000009')), 'DADOS_INVALIDOS', 'test_dados nome');
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','dermap',t_slot(qui,'14:00'),'Fabi','123')), 'DADOS_INVALIDOS', 'test_dados whatsapp');
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','botox',t_slot(qui,'14:00'),'Fabi','98990000009')), 'PROCEDIMENTO_INVALIDO', 'test_procedimento');
end $$;
do $$ declare qui date := t_dia(4); begin  -- test_concorrencia (mesma transação; a de duas sessões roda no run.sh)
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L); select criar_reserva(%L,%L,%L,%L)',
    'dermap',t_slot(qui,'15:00'),'Gabi','98990000010','dermap',t_slot(qui,'15:00'),'Hana','98990000011')), 'HORARIO_INDISPONIVEL', 'test_concorrencia');
end $$;
do $$ begin  -- test_antecedencia e janela
  update config set semanas_abertas = 4;
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','dermap',now() + interval '10 min','Iara','98990000012')), 'FORA_DO_EXPEDIENTE', 'test_antecedencia');
  perform t_eq(t_erro(format('select criar_reserva(%L,%L,%L,%L)','dermap',t_slot(current_date + 40,'09:00'),'Iara','98990000012')), 'FORA_DO_EXPEDIENTE', 'test_janela');
  update config set semanas_abertas = 200;
end $$;
-- test_rls_anon: visitante com a chave pública
set role anon;
do $$ declare n int; begin
  perform t_eq(t_erro('select count(*) from reservas'), 'permission denied for table reservas', 'test_rls_anon reservas');
  perform t_eq(t_erro('insert into procedimentos values (''x'',''x'',1,30,true,99)'), 'permission denied for table procedimentos', 'test_rls_anon insert');
  select count(*) into n from procedimentos; perform t_eq(n::text, '11', 'test_rls_anon procedimentos');
  select count(*) into n from ocupados(current_date, current_date + 30); if n < 1 then raise exception 'anon ocupados'; end if;
end $$;
reset role;
set role authenticated;
do $$ declare n int; begin select count(*) into n from reservas; if n < 5 then raise exception 'authenticated reservas %', n; end if; end $$;
reset role;
delete from reservas;
