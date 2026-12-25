# PRD — Captura de Leads (`NEWSLETTER` e `MODAL-ATENDIMENTO`) com persistência no Supabase

- **Produto:** Poa Floripa Imóveis
- **Documento:** Product Requirements Document (PRD)
- **Versão:** 1.0
- **Data:** 24/12/2026
- **Status:** Decisões ratificadas em 24/12/2026 — em implementação (SQL → serviço → site → admin)
- **Escopo de negócio:** Imóveis de médio/alto padrão **exclusivamente para venda** em Porto Alegre (RS) e Florianópolis (SC)
- **Nomenclatura:** segue `docs/nomenclatura.md` (códigos `NEWSLETTER`, `MODAL-ATENDIMENTO`, `ADMIN.LEADS`)
- **Relação com docs existentes:** complementa `docs/architecture.md`, `docs/code-standards.md`, `docs/design-system.md` e o [PRD v2 do painel admin](prd_painel_admin_imoveis_v2.md). O PRD v2 declarou "CRM de leads (`MODAL-ATENDIMENTO` / `NEWSLETTER`)" como **fora de escopo** (Seção 1.4); este documento formaliza essa evolução.

---

## 1. Contexto, Objetivo e Escopo

### 1.1 Problema a resolver

Hoje os dois pontos de conversão do site são **simulados no cliente** e **não armazenam nada**:

| Parte | Código | Comportamento atual | Perda |
|---|---|---|---|
| Formulário "Receba novidades" | `NEWSLETTER` | `submitNewsletter(e)` (index.html ~linha 2125) apenas chama `preventDefault()` e mostra `#newsletterFeedback`. Campos **não têm `id`**. | E-mail/telefone do lead são descartados. |
| Modal "Solicitar Contato" | `MODAL-ATENDIMENTO` | `submitPrivateVisit(e)` (index.html ~linha 2117) mostra `#visitSuccessFeedback` e fecha em 2 s. Dados do formulário (`#visitSubjectInput`, `#visitNameInput`, `#visitPhoneInput`) **não são enviados a lugar nenhum**. | Nome/telefone/assunto (interesse no imóvel, consultoria, cadastro, encomenda) são descartados. |

Ou seja: todo contato qualificado vindo do site se perde — a conversão pelo WhatsApp depende de o visitante clicar no botão flutuante (`WHATSAPP`).

### 1.2 Objetivo

Persistir no **Supabase** (PostgreSQL, com RLS) cada submissão de `NEWSLETTER` e de `MODAL-ATENDIMENTO` como um **lead** estruturado, e criar no painel `/admin` uma listagem para o proprietário ver, filtrar e acompanhar esses leads — reutilizando a infraestrutura, os padrões e o design system já existentes (PRD v2).

### 1.3 Escopo do MVP

1. Criar a tabela `public.leads` (índices, trigger `updated_at`, RLS) via supabase MCP, versionada em `supabase/schema.sql`.
2. Criar `assets/js/leads-service.js` (camada de serviço zero-build, no mesmo padrão de `imoveis-service.js`).
3. Conectar `submitNewsletter()` e `submitPrivateVisit()` ao serviço, com estados de carregando/erro/sucesso.
4. Criar a view `ADMIN.LEADS` (`/admin/leads`): listagem com busca, filtro por tipo/status, troca rápida de status, observações e exclusão.
5. Atualizar `docs/nomenclatura.md`, `docs/architecture.md` e este arquivo ao concluir.

### 1.4 Fora de escopo (evolução futura)

- WhatsApp API / n8n / webhooks de saída (notificação automática ao telefone do corretor) e e-mail automático de boas-vindas à newsletter.
- Integração com ferramentas de e-mail marketing (Mailchimp, Brevo, Resend) e ópt-in duplo por e-mail.
- RBAC/múltiplos usuários, trilha de auditoria completa e exportação CSV em lote (posso incluir exportação manual de seleção, se aprovada).
- Página pública de política de privacidade (pré-requisito de LGPD, ver Seção 11).

---

## 2. Situação atual (lógica existente)

### 2.1 `NEWSLETTER` — Seção "Receba novidades" (`<section id="contatoSection" data-part="newsletter">`, index.html ~793)

- Formulário (`<form onsubmit="submitNewsletter(event)">` ~805) com 3 campos **sem `id`**: Nome completo (`text`), E-mail (`email`), Telefone (`tel`), todos `required`; botão "Cadastrar-se".
- Feedback: `<p id="newsletterFeedback" class="hidden ...">` (~824), texto fixo de sucesso.
- JS: `submitNewsletter(e)` (~2125) é função **global** de script clássico (chamada inline por `onsubmit`), apenas `preventDefault()` + exibe feedback.

### 2.2 `MODAL-ATENDIMENTO` — Modal "Solicitar Contato" (`<div id="visitModal" data-part="modal-atendimento">`, index.html ~1035)

- Formulário (`<form onsubmit="submitPrivateVisit(event)">` ~1047): `#visitSubjectInput` (readonly), `#visitNameInput` (`text`, required), `#visitPhoneInput` (`tel`, required); botão "Enviar Solicitação".
- Feedback: `<p id="visitSuccessFeedback" class="hidden ...">` (~1066).
- JS (~2100–2123): `openPrivateVisitModal(subjectText)` preenche assunto e abre; `openPrivateVisitFromModal()` monta assunto `Cód. {id} — {title}`; `closePrivateVisitModal()`; `submitPrivateVisit(e)` simula sucesso.
- Triggers que abrem o modal (origem do lead):
  | `origem` proposto | Texto de assunto atual | Onde |
  |---|---|---|
  | `consultoria` | "Consultoria Personalizada — Porto Alegre & Florianópolis" | `CONSULTORIA` (~620) |
  | `rodape-cadastre` | "Cadastrar meu imóvel para venda" | `RODAPE.VEJA-TAMBEM` (~857) |
  | `rodape-encomende` | "Encomendar busca personalizada de imóvel" | `RODAPE.VEJA-TAMBEM` (~858) |
  | `rodape-contato` | "Fale conosco — Atendimento Geral" | `RODAPE.VEJA-TAMBEM` (~859) |
  | `imovel-modal` | "Cód. {id} — {title}" | `MODAL-IMOVEL.LATERAL` (~970, via `openPrivateVisitFromModal()`) |

### 2.3 Infra existente (reuso)

- Supabase: `supabase/schema.sql` (tabela `public.imoveis` + RLS + bucket) e `assets/js/supabase-config.js` (URL/chave `anon`/`STORAGE_BUCKET`).
- Cliente: `assets/js/supabase-client.js` (`getSupabaseClient()`, `isSupabaseConfigured()`).
- Padrão de serviço: `assets/js/imoveis-service.js` (contraretorno `{ data, error }`, `translateSupabaseError()`, `escapeHtml()`, `normalizeSearchText()`, `isUuid()`).
- Painel: `assets/js/admin/router.js` (rotas `login/list/novo/editar`, `ROUTES`, `VIEW_LOADERS`, `setChrome`, `navigate`), `admin/index.html` (`#adminTopbar` com links `data-nav="list"`/`data-nav="form"`), views em `assets/js/admin/views/*.js`, componentes `toast.js` e `confirm-modal.js`.

---

## 3. Modelo de dados — tabela `public.leads` (como guardar no banco)

**Decisão:** usar **uma única tabela** `public.leads` com discriminador `tipo`, em vez de duas tabelas (`newsletter` + `contato`). Justificativa: os dois fluxos representam o mesmo conceito negocial (lead) com variação de campos; uma tabela simplifica RLS, serviço, listagem no admin e futura evolução para CRM. O campo `email` é obrigatório só quando `tipo = 'newsletter'` (constraint condicional).

### 3.1 SQL (a ser versionado em `supabase/schema.sql` e aplicado via MCP)

```sql
-- ---------------------------------------------------------------------------
-- Leads (NEWSLETTER e MODAL-ATENDIMENTO)
-- ---------------------------------------------------------------------------
create table if not exists public.leads (
  id            uuid primary key default gen_random_uuid(),
  tipo          text not null check (tipo in ('newsletter', 'contato')),
  nome          text not null check (char_length(trim(nome)) between 2 and 120),
  email         text check (
                  (tipo = 'newsletter' and email is not null
                    and char_length(trim(email)) between 5 and 254
                    and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
                  or (tipo = 'contato')
                ),
  telefone      text not null check (char_length(trim(telefone)) between 8 and 20),
  assunto       text check (assunto is null or char_length(trim(assunto)) between 2 and 300),
  imovel_codigo text,
  origem        text not null default 'site' check (
                  origem in (
                    'newsletter', 'consultoria', 'imovel-modal',
                    'rodape-cadastre', 'rodape-encomende', 'rodape-contato', 'site'
                  )
                ),
  status        text not null default 'novo' check (
                  status in ('novo', 'em_andamento', 'convertido', 'descartado')
                ),
  observacoes   text not null default '' check (char_length(observacoes) <= 2000),
  consentimento boolean not null default false,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- índices
create index if not exists idx_leads_admin_list
  on public.leads (status, criado_em desc);

create index if not exists idx_leads_tipo
  on public.leads (tipo, criado_em desc);

create index if not exists idx_leads_email
  on public.leads (email) where email is not null;

-- trigger updated_at (reutiliza public.set_updated_at, mas com coluna própria)
create or replace function public.set_leads_updated_at()
returns trigger language plpgsql as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;

drop trigger if exists trg_leads_updated_at on public.leads;
create trigger trg_leads_updated_at
before update on public.leads
for each row execute function public.set_leads_updated_at();

-- RLS: só anônimo insere; só admin lê/atualiza/exclui (leads são privados)
alter table public.leads enable row level security;

drop policy if exists "Anonimo envia lead" on public.leads;
create policy "Anonimo envia lead"
on public.leads for insert to anon
with check (true);

drop policy if exists "Admin le leads" on public.leads;
create policy "Admin le leads"
on public.leads for select to authenticated
using (true);

drop policy if exists "Admin atualiza leads" on public.leads;
create policy "Admin atualiza leads"
on public.leads for update to authenticated
using (true) with check (true);

drop policy if exists "Admin exclui leads" on public.leads;
create policy "Admin exclui leads"
on public.leads for delete to authenticated
using (true);
```

### 3.2 Semântica dos campos

| Campo | Tipo | Obrigatório | Observações |
|---|---|---|---|
| `tipo` | `newsletter` \| `contato` | sim | discriminador dos dois fluxos |
| `nome` | text | sim | 2..120 chars |
| `email` | text | só `newsletter` | formato validado; `null` em `contato` |
| `telefone` | text | sim | foco do negócio (WhatsApp) |
| `assunto` | text | só `contato` | texto mostrado no campo readonly do modal |
| `imovel_codigo` | text | não | extraído de "Cód. {id} — ..." quando `origem='imovel-modal'` |
| `origem` | enum | sim (default `site`) | fonte do lead (marketing/atribuição) |
| `status` | enum | sim (default `novo`) | `novo` → `em_andamento` → `convertido`/`descartado` |
| `observacoes` | text | não | anotações internas do corretor (admin) |
| `consentimento` | boolean | default `false` | LGPD/opt-in (ver Seção 11) |
| `criado_em` / `atualizado_em` | timestamptz | sim | timestamps |

> **Nota de segurança (RLS):** `anon` **só insere**; não há `SELECT` anônimo em `leads`. Somente `authenticated` (o proprietário único, PRD v2 Etapa 0) lê/atualiza/exclui. Logo, dados de terceiros nunca são expostos publicamente.

### 3.3 Nota de migração

Esta tabela é **aditiva** — não altera `public.imoveis`. Pode ser criada por `apply_migration` independente. É importante coordenar com o trabalho em andamento do PRD v2 (ver `docs/status-painel-admin-2026-12-22.md`): se o `supabase/schema.sql` ainda não foi aplicado, este SQL entra no mesmo script (ou em migration separada) antes do teste fim-a-fim.

---

## 4. Decisões a ratificar (propriedade do solicitante — leia antes de implementar)

| ID | Decisão proposta | Alternativa | Recomendação |
|---|---|---|---|
| **D1** | Uma tabela única `public.leads` com `tipo` | Duas tabelas (`newsletter_assinantes`, `contatos`) | ✅ única tabela |
| **D2** | Nomes de colunas em PT-BR (`criado_em`, `atualizado_em`, `telefone`, `consentimento`) para clareza | Manter inglês (`created_at`) como em `imoveis` | Neutra — seguirei PT-BR aqui por ser tabela de CRM, mas posso unificar para inglês se preferir. **(confirmar)** |
| **D3** | `MODAL-ATENDIMENTO` continua sem campo de e-mail (nome + telefone, foco WhatsApp) | Adicionar campo e-mail ao modal | ✅ manter sem e-mail no MVP (adiciono depois se quiser) |
| **D4** | Consumo `anon` (sem login) para gravar leads, com **honeypot + validação + tempo mínimo** anti-bot | Exigir login (inviável no site público) | ✅ `anon` + anti-bot leve; Turnstile como hardening futuro |
| **D5** | Feedback de sucesso mantém o texto atual (não revela que gravou no banco) | Mensagem explícita | ✅ manter tom atual, apenas persistir |
| **D6** | `consentimento` por **checkbox no `NEWSLETTER`** (texto LGPD) e, no `MODAL-ATENDIMENTO`, consentimento assumido por **legítimo interesse** (o usuário está pedindo contato ativamente) | Checkbox nos dois formulários | ✅ conforme proposto (ver Seção 11) |
| **D7** | Rota do admin: `/admin/leads` (seção "Leads" na barra) | `/admin/contatos` | ✅ `leads` (termo usado pelo próprio PRD v2) |

> **Ratificação (24/12/2026):** D2 = colunas em **Português**; D6 = **checkbox só no `NEWSLETTER`** e legítimo interesse no `MODAL-ATENDIMENTO`; D1/D3/D4/D5/D7 aprovadas como propostas.

---

## 5. Arquitetura de implementação

### 5.1 Novos/alterados arquivos

| Caminho | Responsabilidade | Status |
|---|---|---|
| `supabase/schema.sql` | adiciona `public.leads` + índices + trigger + RLS (Seção 3.1) | editar |
| `assets/js/leads-service.js` | camada de serviço de leads (Seção 5.2) | criar |
| `index.html` | conectar `NEWSLETTER` e `MODAL-ATENDIMENTO` ao serviço (Seção 6) | editar |
| `assets/js/admin/views/leads.js` | view `ADMIN.LEADS` (Seção 7) | criar |
| `assets/js/admin/router.js` | rota `/admin/leads` + nav ativa | editar |
| `admin/index.html` | link "Leads" na `#adminTopbar` | editar |
| `docs/nomenclatura.md`, `docs/architecture.md`, `docs/README.md` | registrar `ADMIN.LEADS` e subpartes | editar |

### 5.2 `assets/js/leads-service.js` (contrato)

Reusa `getSupabaseClient`/`isSupabaseConfigured` (`supabase-client.js`) e `translateSupabaseError`/`escapeHtml`/`normalizeSearchText`/`isUuid` (`imoveis-service.js`). Mesmo padrão `{ data, error }` sem lançar exceção.

```js
export const LEADS_TABLE = 'leads';
export const TIPOS_LEAD = Object.freeze(['newsletter', 'contato']);
export const ORIGENS_LEAD = Object.freeze([
  'newsletter', 'consultoria', 'imovel-modal',
  'rodape-cadastre', 'rodape-encomende', 'rodape-contato', 'site',
]);
export const STATUS_LEAD = Object.freeze(['novo', 'em_andamento', 'convertido', 'descartado']);
export const STATUS_LEAD_LABELS = Object.freeze({
  novo: 'Novo',
  em_andamento: 'Em andamento',
  convertido: 'Convertido',
  descartado: 'Descartado',
});

// Validação/mapeamento (formulário → linha do banco)
export function buildLeadPayload(input = {}) { /* valida tipo/nome/email/telefone/origem/consentimento */ }

// Escrita pública (anon) — site público
export async function createLead(payload = {}) { /* client.from(LEADS_TABLE).insert(...) */ }

// Leitura/gestão (authenticated) — painel admin
export async function listLeads(options = {}) { /* order criado_em desc, filters */ }
export async function patchLeadStatus(id, status) { /* client.update({ status }) */ }
export async function patchLeadObservacoes(id, observacoes) { /* client.update({ observacoes }) */ }
export async function deleteLead(id) { /* client.delete().eq('id', id) */ }
```

Auxiliares `translateSupabaseError` recebem novos contextos (`lead-create`, `lead-list`, `lead-patch`, `lead-delete`) para mensagens em pt-BR coerentes.

---

## 6. Requisitos Funcionais — site público

### RF-N1 — `NEWSLETTER` persiste assinatura

- Adicionar `id` nos 3 campos (`#newsletterNameInput`, `#newsletterEmailInput`, `#newsletterPhoneInput`) e checkbox `#newsletterConsentInput` ("Autorizo o contato...") vinculado a `consentimento`.
- `submitNewsletter(e)` vira **async**: `preventDefault()`; desabilita botão (`aria-busy`); valida; chama `createLead({ tipo:'newsletter', nome, email, telefone, origem:'newsletter', consentimento })`.
- Sucesso: mostra `#newsletterFeedback` (texto atual), limpa o formulário. Erro: mostra feedback de erro (novo estado visual, mesmo `<p>` ou paralelo) com mensagem do serviço; se `!isSupabaseConfigured()`, exibe erro amigável "Tente novamente em instantes".
- `onsubmit` continuará apontando para a função global (script clássico, Seção 2.1); o serviço é carregado por `import()` dinâmico dentro do handler (não quebra o carregamento da página e não exige converter o script inteiro em módulo).

### RF-N2 — `MODAL-ATENDIMENTO` persiste solicitação

- `openPrivateVisitModal(subjectText, origem)` ganha o parâmetro opcional `origem` (default `'site'`), armazenado em `<input type="hidden" id="visitOrigemInput">`; os 5 triggers da Seção 2.2 passam seu `origem`.
- `submitPrivateVisit(e)` vira **async**: desabilita botão; monta payload `{ tipo:'contato', nome, telefone, assunto, imovel_codigo, origem, consentimento:true }`; parseia `imovel_codigo` do assunto quando `origem==='imovel-modal'` (regex extrai o identificador após "Cód. ").
- Sucesso: exibe `#visitSuccessFeedback` e fecha em ~2 s (comportamento atual preservado). Erro: mantém modal aberto e mostra erro no mesmo feedback (estilo de erro), sem fechar.

### RF-N3 — Anti-spam e resiliência (site público)

- Campo **honeypot** oculto (ex.: `#leadHp` fora do viewport). Se preenchido, o handler **não** envia e ainda mostra "sucesso" (engana bots) — decisão de produto: comportamento silencioso.
- Tempo mínimo de preenchimento (ex.: rejeitar envio se o form foi submetido < 2 s após a abertura/focus, ou marca de tempo no tipo).
- Limites de tamanho alinhados às constraints SQL (evita violação no banco antes do round-trip).
- Qualquer texto vindo do banco exibido no admin passa por `escapeHtml()`/`textContent` (nunca `innerHTML` com dado cru).

---

## 7. Requisitos Funcionais — painel `/admin` (`ADMIN.LEADS`)

### RF-A1 — Rota e navegação

- Nova rota em `router.js` `ROUTES`: `{ name:'leads', view:'leads', public:false, match: '/admin/leads' }`, registrar no `VIEW_LOADERS` (`import('/assets/js/admin/views/leads.js')`).
- `setChrome()` ganha caso para `view==='leads'` → nav `data-nav="leads"`.
- `admin/index.html`: novo link "Leads" no `#adminTopbar` (`data-nav="leads"`, ícone Lucide ex. `users`/`inbox`), com `data-part="admin-topo"`.

### RF-A2 — Listagem

- `listLeads()` ordenado por `criado_em DESC` (limite 100, padrão D7). Busca instantânea (nome/e-mail/telefone/assunto, insensível a acento/caixa) e filtro por `tipo` e por `status` (com contadores).
- Card/linha do lead exibe: tipo (badge), nome, telefone (link `tel:`/`wa.me`), e-mail (se houver), assunto, origem, data/hora, e status (badge colorido por estado).
- Estado vazio e estado de erro com *Tentar novamente* (padrões existentes do admin).

### RF-A3 — Gestão do lead

- Troca rápida de `status` (seletor ou badges: `novo → em_andamento → convertido → descartado`) via `patchLeadStatus()`.
- Campo/edição de `observacoes` via `patchLeadObservacoes()`.
- Exclusão com `confirm-modal.js` → `deleteLead()`.
- Teléfono clicável para WhatsApp (`https://wa.me/55<somente dígitos>`) respeitando a regra de usar `textContent`/`escapeHtml`.

### RF-A4 — UX e acessibilidade

- `data-part="admin-leads"` na raiz da view; seguir tema claro minimalista (like `ADMIN.LISTA`), alvos de toque ≥ 44×44 px no mobile (corrigir de saída; ver lição A3-1 do QA anterior), foco gerenciado e `Esc` para fechar modal de exclusão.

---

## 8. Nomenclatura (atualizações em `docs/nomenclatura.md`)

| Código | Nova/existente | Âncora no código |
|---|---|---|
| `NEWSLETTER.FORM` | nova subparte | `<form onsubmit="submitNewsletter(event)">` + `#newsletterNameInput`/`#newsletterEmailInput`/`#newsletterPhoneInput`/`#newsletterConsentInput` |
| `NEWSLETTER.FEEDBACK` | nova subparte | `#newsletterFeedback` |
| `MODAL-ATENDIMENTO.ORIGEM` | nova subparte | `#visitOrigemInput` (hidden) |
| `MODAL-ATENDIMENTO.FORM` | nova subparte | `<form onsubmit="submitPrivateVisit(event)">` |
| `ADMIN.LEADS` | nova área (subparte de `ADMIN`) | `assets/js/admin/views/leads.js`: `data-part="admin-leads"` |

Transferências de âncora JS: `submitNewsletter(event)`, `submitPrivateVisit(event)`, `openPrivateVisitModal(subjectText, origem)`.

---

## 9. Plano de execução em etapas (multi-agente, reuso do fluxo do PRD v2)

| Etapa | Responsável | Entregas | Critério de aceite (gate) |
|---|---|---|---|
| **E0** — SQL | `A1` (Supabase MCP) | Adicionar `public.leads` ao `supabase/schema.sql` e `apply_migration` | `list_tables` mostra `public.leads`; `get_advisors` sem alerta crítico de RLS; `anon` não lê/exclui `leads` (teste SQL/API). |
| **E1** — Serviço | `A2` (Core) | `assets/js/leads-service.js` com `createLead`, `listLeads`, `patchLeadStatus`, `patchLeadObservacoes`, `deleteLead` | Contratos JSDoc; validação de campo por campo retorna `ImoveisServiceError` com `.field`. |
| **E2** — Site público | `A4` (Vitrine) | `index.html`: ids+consent no `NEWSLETTER`; `origem` no `MODAL-ATENDIMENTO`; handlers async com loading/erro/sucesso e honeypot | Teste real: submissão de cada origem grava linha em `leads`; erro de rede/repetida não fecha modal indevidamente; feedback legendas corretas. |
| **E3** — Admin | `A3` (Admin UI) | `leads.js` + rota `/admin/leads` + link na topbar | Listagem/filtro/troca de status/observação/exclusão funcionam em 375/768/1280 px; zero `innerHTML` sem escape. |
| **E4** — QA + docs | `A5` (QA) | Bateria QA (site + admin), atualizar `nomenclatura.md`/`architecture.md`/`README.md` | Sem blockers; docs sincronizadas; LGPD (`consentimento`) evidenciado. |

Nota: itens dependentes do andamento do PRD v2 — **se o `supabase/schema.sql` ainda não estiver aplicado**, E0 deve ser o primeiro commit de banco; caso contrário, `leads` entra como migration adicional.

---

## 10. Critérios de aceite e QA (resumo)

- [ ] `NEWSLETTER`: assinatura com e-mail válido cria `leads` com `tipo='newsletter'`, `origem='newsletter'`, `consentimento=true`; e-mail inválido bloqueado no cliente e no banco (constraint).
- [ ] `MODAL-ATENDIMENTO`: cada origem (`consultoria`, `rodape-*`, `imovel-modal`) grava `origem` e `assunto` corretos; `imovel-modal` preenche `imovel_codigo`.
- [ ] Login admin em `/admin/leads` vê todos os leads; bot unauthenticated não consegue `SELECT` (RLS).
- [ ] Anti-spam: honeypot preenchido não cria lead; submissão rápida é ignorada/recusada.
- [ ] 375 px: alvos ≥ 44×44 px; modal de exclusão fecha com `Esc`; sem overflow horizontal.
- [ ] Zero `console.log` em produção; textos via `textContent`/`escapeHtml`.

---

## 11. LGPD e privacidade (pendência de governança)

- O site **não possui política de privacidade** hoje. Para o checkbox de consentimento (`D6`) ter validade, publicar uma política curta (finalidade: retorno de contato / curadoria de imóveis; base legal: consentimento e legítimo interesse; titular pode solicitar exclusão por e-mail/WhatsApp).
- `consentimento` e a **capacidade de exclusão** pelo admin (`deleteLead`) atendem aos direitos de acesso/eliminação de forma mínima.
- Dados mínimos coletados: nome, e-mail (só newsletter), telefone, assunto. **Não** coletar IP/UA/métricas de sessão no MVP (evita superfície adicional).
- O proprietário é o "controlador" (clientes são terceiros); este PRD não trata de retenção automática/retenção por prazo (futuro).

---

## 12. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Spam/anonymous abuse na gravação `anon` | honeypot + tempo mínimo + validação server-side via constraints; Turnstile (`skill turnstile-spin`) se volume exigir |
| Duplicidade de lead (mesmo telefone/e-mail) | aceito no MVP (sem unique por telefone, pois o mesmo contato pode ter vários interesses); dedupe no admin via busca |
| Fraca qualidade do telefone | máscara/normalização no handler (manter apenas dígitos antes de gravar, ou padronizar) |
| Banco ainda não provisionado (bloqueio do PRD v2) | E0 precede funcionalidade; site público continua com fallback de "não configurado" nos formulários |
| Escopo crescer para CRM completo | limite claro no MVP (Seção 1.4) |

---

## 13. Abertura da execução

Implementar exige (1) ratificar as decisões D1–D7 (especialmente D2/D6), (2) confirmar o estado real do Supabase (schema aplicado?) e (3) gerar um `plans/plan-009-leads-newsletter-atendimento.md` com o desdobramento detalhado das tarefas por agente, conforme o fluxo padrão do projeto (Arquiteto → execução → QA).
