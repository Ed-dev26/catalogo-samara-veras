-- Horários ocupados (sem dados pessoais) e criação de reserva com todas as regras
create function ocupados(de date, ate date)
returns table (inicio timestamptz, fim timestamptz)
language sql stable security definer set search_path = public as $$
  select r.inicio, r.fim from reservas r, config c
  where c.id = 1
    and r.inicio < ((ate + 1)::timestamp at time zone 'America/Fortaleza')
    and r.fim > (de::timestamp at time zone 'America/Fortaleza')
    and (r.status in ('confirmado','concluido')
         or (r.status = 'aguardando_pix' and r.criada_em > now() - make_interval(mins => c.hold_min)))
  order by r.inicio
$$;

create function criar_reserva(p_procedimento text, p_inicio timestamptz, p_nome text, p_whatsapp text)
returns table (id uuid, sinal_centavos int, expira_em timestamptz)
language plpgsql volatile security definer set search_path = public as $$
declare
  c config; pr procedimentos; h horarios_trabalho; r reservas;
  v_nome text := btrim(coalesce(p_nome, ''));
  v_wa text := coalesce(p_whatsapp, '');
  v_local timestamp; v_dia date; v_dur interval; v_fim timestamptz; v_vivo timestamptz;
begin
  if length(v_nome) not between 2 and 80 or v_wa !~ '^[0-9]{10,13}$' or p_inicio is null then
    raise exception 'DADOS_INVALIDOS';
  end if;
  select * into pr from procedimentos x where x.id = p_procedimento and x.ativo;
  if not found then raise exception 'PROCEDIMENTO_INVALIDO'; end if;
  select * into c from config x where x.id = 1;
  v_local := p_inicio at time zone 'America/Fortaleza';
  v_dia := v_local::date;
  v_dur := make_interval(mins => pr.duracao_min);
  v_fim := p_inicio + v_dur;
  select * into h from horarios_trabalho x where x.dia_semana = extract(dow from v_dia);
  if not found or not h.ativo
     or exists (select 1 from folgas f where f.data = v_dia)
     or v_local < v_dia + h.inicio
     or v_local + v_dur > v_dia + h.fim
     or (v_local < v_dia + c.almoco_fim and v_local + v_dur > v_dia + c.almoco_ini)
     or extract(epoch from (v_local - (v_dia + h.inicio)))::bigint % (c.passo_min * 60) <> 0
     or p_inicio < now() + make_interval(mins => c.antecedencia_min)
     or v_dia > (now() at time zone 'America/Fortaleza')::date + c.semanas_abertas * 7
  then
    raise exception 'FORA_DO_EXPEDIENTE';
  end if;

  -- uma reserva por vez em cada dia: evita duas clientes no mesmo horário
  perform pg_advisory_xact_lock(hashtext(v_dia::text));
  v_vivo := now() - make_interval(mins => c.hold_min);
  if exists (select 1 from reservas x
             where x.inicio < v_fim and x.fim > p_inicio
               and (x.status in ('confirmado','concluido') or (x.status = 'aguardando_pix' and x.criada_em > v_vivo))) then
    raise exception 'HORARIO_INDISPONIVEL';
  end if;
  if (select count(*) from reservas x
      where x.whatsapp = v_wa and x.status = 'aguardando_pix' and x.criada_em > v_vivo) >= 2 then
    raise exception 'LIMITE_PENDENTES';
  end if;

  insert into reservas (procedimento_id, inicio, fim, nome, whatsapp, valor_centavos, sinal_centavos)
  values (pr.id, p_inicio, v_fim, v_nome, v_wa, pr.preco_centavos, round(pr.preco_centavos / 2.0)::int)
  returning * into r;
  return query select r.id, r.sinal_centavos, r.criada_em + make_interval(mins => c.hold_min);
end $$;
