# Plano 009 — Leads (`NEWSLETTER` e `MODAL-ATENDIMENTO`) com persistência no Supabase

- **PRD base:** [docs/prd-leads-newsletter-atendimento.md](../docs/prd-leads-newsletter-atendimento.md) (v1.0, decisões ratificadas em 24/12/2026)
- **Data:** 24/12/2026
- **Nomenclatura:** `NEWSLETTER`, `MODAL-ATENDIMENTO`, `ADMIN.LEADS`, `DADOS` (tabela `public.leads`)

## Decisões ratificadas
- D1: uma tabela `public.leads` com discriminador `tipo`.
- D2: colunas em **Português** (`criado_em`, `telefone`, `consentimento`…).
- D3: `MODAL-ATENDIMENTO` sem campo de e-mail (nome + telefone).
- D4: gravação `anon` + honeypot + tempo mínimo; Turnstile só em evolução futura.
- D5: feedback de sucesso mantém tom atual.
- D6: checkbox de consentimento **só no `NEWSLETTER`**; `MODAL-ATENDIMENTO` = legítimo interesse (`consentimento: true`).
- D7: rota `/admin/leads`.

## Ordem de execução (sequencial, sem conflito de arquivo)
1. **Banco** — `supabase/schema.sql`: adicionar `public.leads` + índices + trigger + RLS.
2. **Serviço** — criar `assets/js/leads-service.js`.
3. **Site público** — `index.html`: ids/consent no `NEWSLETTER`; `origem` no `MODAL-ATENDIMENTO`; handlers async + honeypot.
4. **Admin** — `assets/js/admin/views/leads.js` + rota no `router.js` + link na `admin/index.html`.
5. **Docs** — `docs/nomenclatura.md`, `docs/architecture.md`.
6. **Tabela real** — aplicar migration no Supabase via MCP (inspecionar antes).
7. **QA** — validação em 375/768/1280 px; conferir RLS anon; zero `console.log`.

## Critérios de aceite
Vide Seção 10 do PRD. Resumo: newsletter grava `tipo='newsletter'` com `consentimento=true`; cada origem do modal grava `origem`/`assunto` (e `imovel_codigo` em `imovel-modal`); `anon` não lê `leads`; admin vê/filtra/altera status/observa/exclui; anti-spam (honeypot + tempo); acessibilidade ≥ 44 px; sem XSS.
