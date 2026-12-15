# Agenda online com sinal via Pix — Samara Veras

Data: 15/12/2026 · Status: aprovado em 15/12/2026

## 1. Por que existe
A Samara não tem nenhum controle de agenda (anota em caderno ou não anota). As clientes marcam pelo WhatsApp, e faltas sem aviso custam horário. A agenda online deixa a cliente escolher um horário livre e garantir a vaga pagando 50% de sinal via Pix. A Samara vê a semana num lugar só.

**Sucesso:** a cliente agenda sozinha pelo celular em poucos minutos. A Samara confirma o Pix com 1 toque e nunca tem duas clientes no mesmo horário.

## 2. Objetivos
- Página de agendamento para clientes, ligada ao catálogo ("Agendar este" abre já com o procedimento escolhido).
- Área da Samara com senha: semana, confirmação do sinal, atendimento concluído/falta, horários de trabalho, folgas.
- Sinal de 50% e restante no dia, **somente via Pix**.
- Dados salvos na nuvem, iguais no celular e no computador.

## 3. Fora do escopo (agora)
- Caixa completo, cadastro de clientes detalhado e funil (painel de gestão, pausado).
- Confirmação automática de Pix (exige empresa de pagamento e taxas).
- Lembretes automáticos por WhatsApp (exige API paga).
- Procedimentos injetáveis (retirados do catálogo; ver nota do projeto).

## 4. Anti-objetivos (seria fracasso mesmo funcionando)
- Expor nome ou telefone de uma cliente para outras pessoas.
- Duas clientes conseguirem o mesmo horário.
- A Samara precisar de ajuda técnica para o uso do dia a dia.

## 5. Decisões já tomadas (pelo usuário e pela Samara, que aprovou o protótipo)
- 11 procedimentos, preços e durações do protótipo:
  limpeza R$120/1h30 · microagulhamento R$250/1h30 · drenagem R$110/1h · revitalização R$150/1h · detox facial R$130/1h · flacidez R$150/1h · detox localizado R$110/1h · dermaplaning R$120/45min · peeling R$180/45min · eletroterapia R$120/45min · hidra gloss R$150/45min.
- Sinal = 50% do preço via Pix. Restante via Pix no dia.
- Reserva fica "aguardando Pix" por **30 min**. Sem confirmação, o horário volta a ficar livre.
- Pausa de almoço 12h–13h. Horários de início a cada 30 min. Cliente não marca com menos de 1h de antecedência. Agenda aberta para as próximas 4 semanas.
- Confirmação do Pix é **manual**: a cliente paga e envia o comprovante no WhatsApp, e a Samara confere no banco e toca em "Confirmar".
- Visual igual ao catálogo e ao protótipo (ouro vivo, branco/cetim).

## 6. Formas de construir consideradas
| | Como | Prós | Contras |
|---|---|---|---|
| **A (escolhida)** | Páginas no Netlify + banco Supabase (grátis) | Rápido, bonito, sincroniza aparelhos, login seguro, pode virar produto | Mais trabalho para construir. Projeto grátis pausa após 1 semana sem uso |
| B | Dados numa Planilha Google da Samara | Grátis, dados na conta dela | Lento (estimativa 1–3 s por ação), visual limitado |
| C | App pronto do mercado | Pronto hoje | Mensalidade, visual genérico, nada para vender |

A foi escolhida porque a Samara parte do zero e precisa de algo agradável no celular, senão volta ao caderno.

## 7. Como funciona (decisões de construção, propostas por Claude)
**Páginas (no mesmo site do Netlify):**
- `/agendar`: fluxo da cliente igual ao protótipo. Aceita `?p=limpeza` para vir do catálogo.
- `/admin`: área da Samara, com login por e-mail e senha.

**Banco (Supabase):**
- Tabelas: `procedimentos`, `horarios_trabalho` (por dia da semana), `folgas`, `reservas` (procedimento, data/hora, nome, WhatsApp, status, criada_em).
- Status: aguardando_pix → confirmado → concluído | faltou. Também cancelado e expirado.
- **Privacidade:** a página pública **não lê a tabela de reservas**. Ela chama uma função do banco que devolve só os horários ocupados, sem nomes. Só a Samara logada vê nomes e telefones (regras de acesso do Supabase, RLS).
- **Sem horário duplo:** a reserva é criada por uma função no banco que confere, no mesmo instante, se o horário ainda está livre. Duas clientes ao mesmo tempo: só uma consegue.
- Reserva "aguardando Pix" com mais de 30 min deixa de contar como ocupada.

**Pix:**
- Mostrar chave Pix, **QR Code** e **Pix copia e cola já com o valor do sinal**. O código é gerado na própria página, no padrão do Banco Central, sem empresa de pagamento e sem taxa.
- Botão "Já paguei · enviar comprovante" abre o WhatsApp da Samara com o resumo da reserva pronto.

**Avisos para a cliente:**
- Política de cancelamento curta antes de pagar (texto a definir com a Samara).
- Linha de privacidade no formulário: "Seus dados são usados só para o agendamento".

**Para o projeto não pausar:** tarefa automática diária (GitHub) que faz uma consulta simples ao banco, para o Supabase não considerar o projeto parado.

**Catálogo:** o botão "Agendar este" passa a abrir `/agendar?p=<procedimento>`. O botão de WhatsApp continua para dúvidas.

**Decisões de Claude (podem ser corrigidas):**
- Fuso horário: America/Fortaleza (horário do Maranhão, UTC−3).
- A cliente não cancela nem remarca pelo site: faz isso pelo WhatsApp, e a Samara ajusta na área dela.
- Ao lançar a versão real, a página `/agenda-demo` é removida.

## 8. O que falta e só o usuário ou a Samara podem fornecer
1. **Dono das contas:** a conta do Supabase fica no nome da Samara (recomendado no guia de negócio) ou do usuário?
2. **Acesso para Claude criar o banco:** um token de acesso do Supabase, pelo formulário seguro, nunca no chat.
3. **Chave Pix da Samara** e o **nome que aparece no Pix** (deve ser igual ao da conta bancária).
4. **Política de cancelamento:** ex.: "remarcação com 24h de antecedência; falta sem aviso perde o sinal". **Não sei** os limites legais. Vale confirmar com um advogado.
5. **E-mail de login** da Samara para a área dela.

## 9. Riscos e incertezas
- **Não sei** se o plano grátis do Supabase inclui backup automático. A área da Samara terá "Exportar reservas" (planilha).
- Comprovante falso: a confirmação é manual exatamente para ela conferir no banco antes.
- LGPD: dados mínimos (nome e WhatsApp). Detalhes jurídicos **não sei**.
- Microagulhamento e peeling químico: a Samara ainda deve confirmar os limites da formação dela.

## 10. Deixado para quem constrói
Estrutura dos arquivos, biblioteca de QR Code, textos finais de interface, testes.
