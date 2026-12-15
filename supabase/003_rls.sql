-- Segurança: visitante (anon) só lê o que é público; dados das clientes só para a Samara (authenticated)
alter table procedimentos enable row level security;
alter table horarios_trabalho enable row level security;
alter table folgas enable row level security;
alter table config enable row level security;
alter table reservas enable row level security;

revoke all on procedimentos, horarios_trabalho, folgas, config, reservas from anon;
grant select on procedimentos, horarios_trabalho, folgas, config to anon;
grant select, insert, update, delete on procedimentos, horarios_trabalho, folgas, config, reservas to authenticated;

create policy leitura_publica on procedimentos for select to anon using (ativo);
create policy leitura_publica on horarios_trabalho for select to anon using (true);
create policy leitura_publica on folgas for select to anon using (true);
create policy leitura_publica on config for select to anon using (true);

create policy samara on procedimentos for all to authenticated using (true) with check (true);
create policy samara on horarios_trabalho for all to authenticated using (true) with check (true);
create policy samara on folgas for all to authenticated using (true) with check (true);
create policy samara on config for all to authenticated using (true) with check (true);
create policy samara on reservas for all to authenticated using (true) with check (true);

revoke all on function ocupados(date, date), criar_reserva(text, timestamptz, text, text), tocar_atualizada_em() from public, anon, authenticated;
grant execute on function ocupados(date, date), criar_reserva(text, timestamptz, text, text) to anon, authenticated;
