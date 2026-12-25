# PRD v2.0 + Especificação Multi-Agente — Painel Administrativo de Imóveis (`/admin`) com Supabase e MCP

- **Produto:** Poa Floripa Imóveis
- **Documento:** Product Requirements Document (PRD) & Especificação de Execução Multi-Agente
- **Versão:** 2.0 (Consolidado com ajustes técnicos, Supabase MCP e arquitetura multi-agente)
- **Data:** 20/12/2026
- **Status:** Pronto para execução em etapas na IDE
- **Escopo de negócio:** Gestão de imóveis de médio e alto padrão **exclusivamente para venda** em Porto Alegre (RS) e Florianópolis (SC)
- **Relação com docs existentes:** Substitui a v1.0 deste PRD e preserva as diretrizes visuais e de código definidas em `docs/architecture.md`, `docs/design-system.md`, `docs/code-standards.md` e `docs/nomenclatura.md`.

---

## 1. Contexto, Objetivo e Escopo

### 1.1 Problema a resolver
Todo o catálogo da **Poa Floripa Imóveis** está hoje embutido no bloco `DADOS` de `index.html` (`const PROPERTIES` e 8 imagens JPEG em base64, fazendo o HTML pesar ~1 MB). Qualquer novo imóvel, alteração de valor, troca de foto ou baixa de imóvel vendido exige edição manual de código e novo deploy na Vercel.

### 1.2 Objetivo
Construir um painel administrativo próprio em `/admin`, integrado ao **Supabase** (PostgreSQL + Storage + Auth) e provisionado via **Supabase MCP**, para que o proprietário — inclusive pelo celular — cadastre, edite, reordene fotos (otimizadas automaticamente em WebP) e altere o status dos imóveis com atualização imediata no site público.

### 1.3 Escopo do MVP
- Provisionamento automatizado da infraestrutura no Supabase (tabela, índices, trigger, RLS, bucket `imoveis-fotos` e policies de Storage) via **Supabase MCP**.
- Autenticação de administrador único em `/admin/login` (e-mail/senha via Supabase Auth, cadastro público desativado).
- Listagem administrativa (`/admin`) com busca, filtro por status/cidade, toggle rápido de `destaque`, troca rápida de `status`, edição e exclusão com confirmação.
- Formulário mobile-first (`/admin/novo` e `/admin/editar/:id`) com `slug` automático, validações em português e upload múltiplo com compressão client-side para **WebP** (máx. 1600 px), `cacheControl` longo, escolha de capa (índice `0`), reordenação e exclusão segura.
- Integração dinâmica no site público (`VITRINE`, `HERO.BUSCA`, `MODAL-IMOVEL`, `DRAWER-CATALOGO`) com carregamento sob demanda (apenas capa na vitrine, `loading="lazy"`, galeria completa somente no modal), skeleton, empty state e remoção do bloco base64 após homologação.

### 1.4 Fora de escopo (evolução futura)
- Múltiplos perfis/RBAC, trilha de auditoria e CRM de leads (`MODAL-ATENDIMENTO` / `NEWSLETTER`).
- Integrações com WhatsApp API, n8n, portais imobiliários (ZAP, VivaReal, OLX) ou webhooks.
- Páginas individuais indexáveis por imóvel (`/imoveis/:slug`) com SSR/SSG (a coluna `slug` já nasce pronta no banco).
- Locação/temporada (negócio estritamente **somente venda**) e importação em lote via CSV/Excel.

---

## 2. Decisões Arquiteturais Ratificadas (D1–D7 e Ajustes Técnicos)

Todas as ambiguidades da v1.0 ficam oficialmente fechadas com as regras obrigatórias abaixo:

| ID | Decisão Ratificada | Regra Obrigatória de Implementação |
|---|---|---|
| **D1** | **Stack Zero-build (HTML + Vanilla JS ESM)** | Manter sem Vite/Next.js e sem `package.json`. O painel vive em `/admin/index.html` + ES Modules em `/assets/js/` consumindo `@supabase/supabase-js` v2 via CDN ESM (`esm.sh`). |
| **D2** | **Campos extras do site atual** | Manter `area_total`, `condominio`, `iptu` e `caption` (por foto) como campos opcionais no banco e no formulário; ocultar linhas vazias na UI pública. |
| **D3** | **Exibição e ordenação de `reservado` e `vendido`** | Exibir na vitrine pública com selo discreto em `VITRINE.CARD.RODAPE` (sem poluir a foto). Ordenar sempre **`disponivel` primeiro**, depois `reservado` e por fim `vendido`; dentro de cada grupo, ordenar por `destaque DESC, created_at DESC`. |
| **D4** | **Campo `banheiros`** | Salvar no banco e exibir no formulário `/admin`; renderizar em `MODAL-IMOVEL.INFO` somente quando `banheiros > 0` (mantendo o card enxuto). |
| **D5** | **Tema visual híbrido do `/admin`** | Login e barra superior em Dark Navy/Petróleo (`#041B24` / `#072A36`) com glassmorphism e acentos ciano (`#00B4D8`); área interna de listagem e formulários em claro minimalista (`#F9F9F8` / `#FFFFFF`) para leitura confortável no celular. |
| **D6** | **Migração sem `seed.sql` de imagens** | `seed.sql` não envia binários ao Storage. Durante a homologação, o `index.html` mantém fallback automático para `PROPERTIES` caso a configuração do Supabase esteja ausente. Após cadastrar os imóveis reais pelo `/admin`, remover o bloco base64 de `index.html` (reduzindo o HTML de ~1 MB para poucos KB). |
| **D7** | **Sem paginação no MVP** | Limite de segurança de 100 registros por consulta com filtragem instantânea em memória. |
| **AT1** | **Caminhos absolutos em `/admin`** | Todo `<script>`, `<link>`, `<img>` e `import` em `/admin/index.html` e nos módulos de `/admin` deve começar com `/` (ex.: `/assets/js/...`, `/assets/img/...`), evitando quebra ao dar `F5` em `/admin/editar/:id`. O roteador deve aceitar `/admin` e `/admin/` igualmente. |
| **AT2** | **Configuração estática sem cold-start** | Usar arquivo estático `/assets/js/supabase-config.js` contendo `SUPABASE_URL` e `SUPABASE_ANON_KEY` (a chave `anon` é pública por definição; a proteção real é o RLS). Evitar `/api/public-config.js` no MVP para eliminar latência extra e permitir testes locais com `npx serve .`. |
| **AT3** | **Exclusão segura de fotos (2 tempos)** | Na edição de imóvel, clicar na lixeira **não apaga do Storage na hora**: apenas marca o `path` em uma fila `pendingDeletes` na memória do formulário. Ao clicar em **Salvar imóvel**, o código primeiro atualiza `imagens` no Postgres e **só depois** executa `storage.remove(pendingDeletes)`. Se o usuário cancelar a edição, nenhuma foto é perdida. |
| **AT4** | **Performance de imagens e CDN** | Compressão client-side para WebP (máx. 1600 px, qualidade `0.82`), upload com `cacheControl: '31536000'` (1 ano, seguro pois cada nome leva timestamp único), limite de 5 MB no bucket, `loading="lazy"` + `decoding="async"` na vitrine e download apenas de `imagens[0]` fora do modal. |
| **AT5** | **Região e plano Supabase** | Criar o projeto na região **South America (São Paulo — `sa-east-1`)**. Ciente de que o plano **Free** (US$ 0/mês: 1 GB storage, 5 GB egress + 5 GB cached egress, 500 MB DB) pausa após **7 dias sem atividade** e não tem backup automático; para produção definitiva sem pausa e com backup diário, considerar o plano **Pro** (US$ 25/mês: 100 GB storage, 250 GB egress + 250 GB cached egress). |

---

## 3. Instalação e Governança do Supabase MCP (Etapa 0)

O provisionamento do banco, RLS, bucket e políticas de Storage será executado pelo agente da IDE conectado ao **Servidor MCP Oficial do Supabase** (`https://mcp.supabase.com/mcp`).

### 3.1 Configuração do MCP na IDE
Adicione a configuração abaixo no cliente MCP da sua IDE (ex.: `.cursor/mcp.json`, `.vscode/mcp.json`, `.mcp.json` ou via `npx add-mcp 'https://mcp.supabase.com/mcp'`):

```json
{
  "mcpServers": {
    "supabase": {
      "type": "http",
      "url": "https://mcp.supabase.com/mcp?project_ref=<PROJECT_REF>&features=database,docs,development,debugging"
    }
  }
}
```

- **Autenticação:** na primeira conexão, a IDE abrirá o navegador para login OAuth 2.1 na sua conta Supabase (sem precisar gerar Personal Access Token manual).
- **Escopo por projeto:** substitua `<PROJECT_REF>` pelo identificador do projeto na URL do dashboard (`https://supabase.com/dashboard/project/<PROJECT_REF>`). Se o projeto ainda não existir e você quiser criá-lo pelo agente, conecte primeiro sem `project_ref` incluindo `account` em `features`, crie o projeto em `sa-east-1`, e depois fixe o `project_ref`.

### 3.2 Regras de Segurança do MCP
1. **Aprovação manual ligada:** mantenha a confirmação manual de chamadas de ferramenta ativa na IDE para revisar todo SQL antes da execução (`apply_migration` e `execute_sql`).
2. **Nunca trafegar senhas pelo LLM:** a senha do proprietário **não** deve ser enviada no chat nem criada via SQL pelo agente.
3. **Trava pós-implantação:** ao concluir a Etapa 1 (ou após o go-live), altere a URL do MCP para incluir `&read_only=true` (ou desative o servidor MCP no workspace) para evitar alterações acidentais em produção.

### 3.3 Matriz de Responsabilidade: MCP vs. Manual no Dashboard

| Ação | Quem executa | Como |
|---|---|---|
| Criar tabela `public.imoveis`, índices e trigger `updated_at` | **Agente via Supabase MCP** | `apply_migration` |
| Ativar RLS e aplicar políticas de `public.imoveis` | **Agente via Supabase MCP** | `apply_migration` |
| Criar bucket público `imoveis-fotos` (5 MB, WebP/JPEG/PNG) e policies em `storage.objects` | **Agente via Supabase MCP** | `apply_migration` / `execute_sql` |
| Auditar segurança e performance (RLS, índices, permissões) | **Agente via Supabase MCP** | `get_advisors` |
| Obter `SUPABASE_URL` e `SUPABASE_ANON_KEY` (publishable key) para gravar em `supabase-config.js` | **Agente via Supabase MCP** | `get_project_url` e `get_publishable_keys` |
| **Desativar cadastro público** (*Allow new users to sign up = OFF*) | **Manual no Dashboard** | *Authentication → Providers → Email* |
| **Criar usuário do proprietário** (e-mail + senha forte + *Auto Confirm*) | **Manual no Dashboard** | *Authentication → Users → Add User* |
| Configurar *Site URL* de produção | **Manual no Dashboard** | *Authentication → URL Configuration* |

---

## 4. Arquitetura Técnica Consolidada

### 4.1 SQL de Provisionamento (`supabase/schema.sql`)
Este script é versionado no repositório e aplicado pelo `Agente-Supabase-MCP` via `apply_migration`:

```sql
create extension if not exists pgcrypto;

-- 1. Tabela principal de imóveis (somente venda)
create table if not exists public.imoveis (
  id           uuid primary key default gen_random_uuid(),
  codigo       text not null unique,
  titulo       text not null,
  slug         text not null unique,
  finalidade   text not null default 'venda' check (finalidade = 'venda'),
  tipo         text not null check (
                 tipo in (
                   'Sobrado', 'Cobertura', 'Apartamento', 'Condomínio',
                   'Casa', 'Terreno', 'Sala Comercial', 'Loja'
                 )
               ),
  cidade       text not null check (cidade in ('Porto Alegre', 'Florianópolis')),
  uf           text not null default 'RS' check (uf in ('RS', 'SC')),
  bairro       text not null,
  preco        numeric(14, 2) not null check (preco >= 0),
  condominio   text,
  iptu         text,
  area         numeric(10, 2) not null check (area >= 0),
  area_total   numeric(10, 2) check (area_total >= 0),
  dormitorios  smallint not null default 0 check (dormitorios >= 0),
  suites       smallint not null default 0 check (suites >= 0),
  banheiros    smallint not null default 0 check (banheiros >= 0),
  vagas        smallint not null default 0 check (vagas >= 0),
  descricao    text not null default '',
  diferenciais text[] not null default '{}',
  imagens      jsonb not null default '[]'::jsonb, -- [{"url":"...","path":"...","caption":"..."}]; índice 0 = capa
  status       text not null default 'disponivel' check (
                 status in ('disponivel', 'reservado', 'vendido', 'oculto')
               ),
  destaque     boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- 2. Índices
create index if not exists idx_imoveis_public_list
  on public.imoveis (status, destaque desc, created_at desc)
  where status <> 'oculto';

create index if not exists idx_imoveis_cidade_tipo
  on public.imoveis (cidade, tipo)
  where status <> 'oculto';

-- 3. Trigger de updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_imoveis_updated_at on public.imoveis;
create trigger trg_imoveis_updated_at
before update on public.imoveis
for each row execute function public.set_updated_at();

-- 4. RLS da tabela public.imoveis
alter table public.imoveis enable row level security;

drop policy if exists "Leitura publica de imoveis visiveis" on public.imoveis;
create policy "Leitura publica de imoveis visiveis"
on public.imoveis for select to anon
using (status <> 'oculto');

drop policy if exists "Admin le todos os imoveis" on public.imoveis;
create policy "Admin le todos os imoveis"
on public.imoveis for select to authenticated
using (true);

drop policy if exists "Admin insere imoveis" on public.imoveis;
create policy "Admin insere imoveis"
on public.imoveis for insert to authenticated
with check (true);

drop policy if exists "Admin atualiza imoveis" on public.imoveis;
create policy "Admin atualiza imoveis"
on public.imoveis for update to authenticated
using (true) with check (true);

drop policy if exists "Admin exclui imoveis" on public.imoveis;
create policy "Admin exclui imoveis"
on public.imoveis for delete to authenticated
using (true);

-- 5. Bucket público imoveis-fotos (limite 5 MB por arquivo)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'imoveis-fotos',
  'imoveis-fotos',
  true,
  5242880,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 6. Policies de Storage
drop policy if exists "Leitura publica imoveis-fotos" on storage.objects;
create policy "Leitura publica imoveis-fotos"
on storage.objects for select to public
using (bucket_id = 'imoveis-fotos');

drop policy if exists "Admin envia imoveis-fotos" on storage.objects;
create policy "Admin envia imoveis-fotos"
on storage.objects for insert to authenticated
with check (bucket_id = 'imoveis-fotos');

drop policy if exists "Admin atualiza imoveis-fotos" on storage.objects;
create policy "Admin atualiza imoveis-fotos"
on storage.objects for update to authenticated
using (bucket_id = 'imoveis-fotos');

drop policy if exists "Admin exclui imoveis-fotos" on storage.objects;
create policy "Admin exclui imoveis-fotos"
on storage.objects for delete to authenticated
using (bucket_id = 'imoveis-fotos');
```

### 4.2 Estrutura de Arquivos do Projeto

| Caminho | Responsabilidade |
|---|---|
| `supabase/schema.sql` | Fonte versionada do schema, RLS, bucket e policies aplicados via MCP. |
| `vercel.json` | Rewrites SPA (`/admin` e `/admin/(.*)` → `/admin/index.html`) mantendo `cleanUrls: true` e `trailingSlash: false`. |
| `assets/js/supabase-config.js` | Configuração pública (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `STORAGE_BUCKET`). Zero cold-start. |
| `assets/js/supabase-client.js` | Instância singleton de `@supabase/supabase-js` v2 via `esm.sh`. |
| `assets/js/imoveis-service.js` | CRUD completo, ordenação pública (`disponivel` → `reservado` → `vendido`, depois `destaque DESC, created_at DESC`), upload com `cacheControl: '31536000'` e exclusão em 2 tempos. |
| `assets/js/image-webp.js` | Redimensionamento proporcional (máx. 1600 px) e conversão para WebP (`0.82`) com fallback JPEG (`0.85`), rejeitando originais > 15 MB. |
| `admin/index.html` | Entrada da SPA `/admin` com `noindex, nofollow`, tokens Tailwind oficiais e **apenas caminhos absolutos** (`/assets/...`). |
| `assets/js/admin/router.js` | Roteador History API cobrindo `/admin`, `/admin/`, `/admin/login`, `/admin/novo`, `/admin/editar/:id`. |
| `assets/js/admin/auth.js` | Guard de autenticação (`getSession`, `onAuthStateChange`, `signInWithPassword`, `signOut`). |
| `assets/js/admin/views/login.js` | Tela de login em Dark Navy + glassmorphism com logo oficial. |
| `assets/js/admin/views/list.js` | Listagem com busca, filtros, toggle rápido de `destaque`, troca rápida de `status` e exclusão com confirmação. |
| `assets/js/admin/views/form.js` | Formulário em 4 blocos (Identificação, Localização/Medidas, Detalhes, Fotos) com `pendingDeletes` e aviso `beforeunload`. |
| `assets/js/admin/components/image-uploader.js` | Drag-and-drop + seleção mobile, progresso individual, capa (índice `0`), reordenação (`←`/`→` e drag), legenda e fila de exclusão segura. |
| `assets/js/admin/components/toast.js` | Notificações de feedback em português. |
| `assets/js/admin/components/confirm-modal.js` | Modal acessível de confirmação destrutiva (`Esc` + foco gerenciado). |
| `index.html` | Leitura dinâmica no site público (`VITRINE`, `HERO.BUSCA`, `MODAL-IMOVEL`, `DRAWER-CATALOGO`) com skeleton, `loading="lazy"`, contadores dinâmicos e mosaico 1..N. |

---

## 5. Requisitos Funcionais Consolidados (RF01–RF05)

- **RF01 — Autenticação (`/admin/login`):** login com e-mail/senha, mensagens de erro em português, persistência de sessão no `F5`, redirecionamento automático de rotas protegidas, listener `onAuthStateChange` e botão *Sair*.
- **RF02 — Listagem (`/admin`):** busca instantânea por título/código/bairro (sem acento/case-insensitive), filtro por status (com contadores) e cidade, miniatura da capa, preço formatado em BRL, toggle otimista de `destaque`, seletor rápido de `status`, ações *Editar* e *Excluir* (com modal exibindo código + título).
- **RF03 — Cadastro e Edição (`/admin/novo` e `/admin/editar/:id`):** 4 blocos (Identificação, Localização/Medidas, Detalhes, Fotos), `finalidade` travada em *Venda*, 8 tipos oficiais (`Sobrado`, `Cobertura`, `Apartamento`, `Condomínio`, `Casa`, `Terreno`, `Sala Comercial`, `Loja`), seleção de cidade preenchendo `uf` automaticamente, `slug` automático editável, tratamento do erro `23505` (código duplicado) e alerta `beforeunload` para alterações não salvas.
- **RF04 — Gestão de Imagens:** seleção múltipla (desktop/celular), compressão WebP ≤ 1600 px, upload em `imoveis/{imovel_id}/{timestamp}-{nome}.webp` com `cacheControl: '31536000'`, barra de progresso por item com botão *Tentar novamente*, badge *Capa* no índice `0`, reordenação por botões `←`/`→` e drag-and-drop, legenda opcional e **exclusão em 2 tempos** (em edição: acumula em `pendingDeletes`, salva Postgres e só então remove do Storage; em cadastro novo cancelado: limpa os arquivos enviados naquela sessão).
- **RF05 — Consumo no Site Público:** consulta de imóveis `status <> 'oculto'` ordenados por prioridade de status (`disponivel`, `reservado`, `vendido`) + `destaque DESC, created_at DESC`, skeleton de 3 cards no carregamento, selo discreto para `reservado`/`vendido` em `VITRINE.CARD.RODAPE`, contadores dinâmicos em `VITRINE.FILTRO-CIDADES`, contagem dinâmica de fotos no rodapé do card, `loading="lazy"` + `decoding="async"` apenas na capa na vitrine, mosaico adaptativo para 1 a N fotos (com `+N fotos` na 5ª célula e navegação completa no Lightbox) e sanitização contra XSS (`escapeHtml` / `textContent`).

---

## 6. Arquitetura Multi-Agente (Papéis, Fronteiras e Handoffs)

Para executar o projeto com segurança, paralelismo controlado e zero conflito de edição no mesmo arquivo, as tarefas são distribuídas entre **6 agentes especializados**:

| Agente | Especialidade | Arquivos que PODE criar/editar | Ferramentas / Restrições |
|---|---|---|---|
| **A0 — Orquestrador** | Planejamento, validação de gates entre etapas, gestão de dependências e revisão de handoffs | `plans/*` | Não escreve código de produção; libera a etapa seguinte somente após todos os critérios de aceite da etapa anterior passarem. |
| **A1 — Agente-Supabase-MCP** | Infraestrutura de dados, RLS, Storage e auditoria no Supabase | `supabase/schema.sql`, `assets/js/supabase-config.js` | Único agente autorizado a chamar ferramentas de escrita do **Supabase MCP** (`apply_migration`, `execute_sql`, `get_advisors`, `get_project_url`, `get_publishable_keys`). Proibido manipular senhas ou `service_role`. |
| **A2 — Agente-Core-Servicos** | Camada de dados JS, compressão de imagem e roteamento Vercel | `vercel.json`, `assets/js/supabase-client.js`, `assets/js/imoveis-service.js`, `assets/js/image-webp.js` | Não altera `index.html` nem arquivos de UI do `/admin`. Garante contratos de entrada/saída tipados via JSDoc. |
| **A3 — Agente-Admin-UI** | SPA administrativa (`/admin`), autenticação, listagem, formulário e uploader | `admin/index.html`, `assets/js/admin/**` | Obrigado a usar caminhos absolutos (`/assets/...`), design system oficial (tema híbrido D5) e exclusão de fotos em 2 tempos (AT3). Não edita `index.html`. |
| **A4 — Agente-Publico-Vitrine** | Integração da vitrine pública, filtros, modal, drawer e performance | `index.html` | Único agente autorizado a editar `index.html`. Proibido quebrar efeitos assinatura (`ESTILO.EFEITOS`) ou remover o fallback antes da homologação. |
| **A5 — Agente-QA-Seguranca** | Testes end-to-end, auditoria XSS/RLS, validação responsiva e documentação final | `docs/nomenclatura.md`, `docs/architecture.md`, relatórios de QA em `plans/` | Somente leitura em código de produção (abre lista objetiva de correções para A2/A3/A4 se algum teste falhar). |

### Protocolo de Handoff entre Agentes
Ao finalizar uma etapa, o agente responsável entrega um bloco curto de handoff contendo:
1. **Arquivos criados/alterados** (caminhos exatos);
2. **Contratos exportados** (assinaturas de funções/endpoints/tabelas prontos para o próximo agente);
3. **Evidências dos critérios de aceite** (saída de validação, testes ou advisors);
4. **Pendências ou bloqueios** (ex.: passo manual no Dashboard pendente do usuário).

---

## 7. Plano de Execução em Etapas (Tasks Atreladas aos Agentes)

### Etapa 0 — Setup e Validação do Supabase MCP (Pré-requisito)
- **Responsável:** Usuário + `A0 — Orquestrador`
- **Dependências:** Nenhuma

| Task | Agente | Descrição e Entregas | Critério de Aceite (Gate) |
|---|---|---|---|
| **T0.1** | Usuário / `A0` | Configurar o servidor MCP hospedado (`https://mcp.supabase.com/mcp`) na IDE com `project_ref` do projeto em `sa-east-1` e concluir o login OAuth no navegador. | Comando de teste no agente (`list_tables` via MCP) responde com sucesso sem erro de autenticação. |
| **T0.2** | Usuário (Manual) | No Dashboard do Supabase: desativar *Allow new users to sign up* e criar a conta do proprietário em *Authentication → Users → Add User* (*Auto Confirm = ON*). | Tentativa de `signUp` anônimo é recusada pelo Supabase Auth; login do proprietário pronto para teste na Etapa 3. |

---

### Etapa 1 — Provisionamento Supabase via MCP
- **Responsável:** `A1 — Agente-Supabase-MCP`
- **Dependências:** Gate da Etapa 0

| Task | Agente | Descrição e Entregas | Critério de Aceite (Gate) |
|---|---|---|---|
| **T1.1** | `A1` | Criar `supabase/schema.sql` exatamente conforme Seção 4.1 e aplicar no projeto via MCP (`apply_migration`). | Tabela `public.imoveis`, índices, trigger `trg_imoveis_updated_at`, RLS e bucket `imoveis-fotos` existem no banco. |
| **T1.2** | `A1` | Executar auditoria de segurança e performance via MCP (`get_advisors`) e testar via SQL/API que `anon` só lê `status <> 'oculto'` e não escreve. | `get_advisors` sem alertas críticos de RLS em `public.imoveis` ou `storage.objects`. |
| **T1.3** | `A1` | Obter `SUPABASE_URL` e `SUPABASE_ANON_KEY` via MCP (`get_project_url`, `get_publishable_keys`) e gerar `assets/js/supabase-config.js` (sem `service_role`). | Arquivo criado e validado com `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `STORAGE_BUCKET = 'imoveis-fotos'`. |

---

### Etapa 2 — Camada Core de Serviços, Compressão WebP e `vercel.json`
- **Responsável:** `A2 — Agente-Core-Servicos`
- **Dependências:** Gate da Etapa 1 (pode rodar em paralelo com a preparação visual de `admin/index.html` após `T1.3`)

| Task | Agente | Descrição e Entregas | Critério de Aceite (Gate) |
|---|---|---|---|
| **T2.1** | `A2` | Atualizar `vercel.json` adicionando rewrites SPA para `/admin` e `/admin/(.*)` → `/admin/index.html`, preservando `cleanUrls` e `trailingSlash`. | JSON válido; rotas `/admin`, `/admin/login`, `/admin/novo` e `/admin/editar/abc` resolvem para `/admin/index.html`. |
| **T2.2** | `A2` | Criar `assets/js/supabase-client.js` (singleton `@supabase/supabase-js` v2 via `esm.sh` + helper `isSupabaseConfigured()`). | Importação ESM funciona sem bundler no navegador e retorna instância válida. |
| **T2.3** | `A2` | Criar `assets/js/image-webp.js` com redimensionamento proporcional (máx. 1600 px), conversão `image/webp` (`0.82`), fallback JPEG (`0.85`), validação de limite 15 MB e sanitização de nome de arquivo. | Foto de teste > 3 MB é convertida no navegador para WebP ≤ 1600 px e ≤ 400 KB com orientação preservada. |
| **T2.4** | `A2` | Criar `assets/js/imoveis-service.js` com `listPublicImoveis()`, `listAdminImoveis()`, `getImovelById()`, `upsertImovel()`, `patchImovel()`, `deleteImovelWithPhotos()`, `uploadImovelPhoto()` (com `cacheControl: '31536000'`) e `removeStoragePaths()`. Implementar ordenação pública D3 (`disponivel` → `reservado` → `vendido`, depois `destaque DESC, created_at DESC`) e tradução do erro `23505`. | Todos os métodos documentados em JSDoc, testados e retornando erros amigáveis em pt-BR. |

---

### Etapa 3 — Shell, Autenticação e Roteamento do `/admin`
- **Responsável:** `A3 — Agente-Admin-UI`
- **Dependências:** `T2.1` e `T2.2`

| Task | Agente | Descrição e Entregas | Critério de Aceite (Gate) |
|---|---|---|---|
| **T3.1** | `A3` | Criar `admin/index.html` com `<meta name="robots" content="noindex, nofollow">`, tokens Tailwind oficiais (tema híbrido D5), fontes `Cormorant Garamond` + `Plus Jakarta Sans`, Lucide Icons e **todos os caminhos absolutos** (`/assets/...`). | Página carrega sem erros 404 mesmo quando aberta diretamente em `/admin/editar/teste-123`. |
| **T3.2** | `A3` | Criar `assets/js/admin/auth.js`, `assets/js/admin/router.js`, `assets/js/admin/components/toast.js` e `confirm-modal.js`. | Acesso deslogado em `/admin*` redireciona para `/admin/login`; `router.js` normaliza `/admin/` → `/admin`; modal fecha com `Esc`. |
| **T3.3** | `A3` | Criar `assets/js/admin/views/login.js` em Dark Navy + glassmorphism com logo `/assets/img/logo-poa-floripa-imoveis.png`. | Login válido mantém sessão após `F5`; credencial inválida mostra erro em português; botão *Sair* encerra sessão e bloqueia rotas. |

---

### Etapa 4 — CRUD de Imóveis e Uploader WebP no `/admin`
- **Responsável:** `A3 — Agente-Admin-UI`
- **Dependências:** `T2.3`, `T2.4` e Etapa 3

| Task | Agente | Descrição e Entregas | Critério de Aceite (Gate) |
|---|---|---|---|
| **T4.1** | `A3` | Criar `assets/js/admin/views/list.js` com busca por título/código/bairro, filtro por status (com contadores) e cidade, toggle otimista de `destaque`, troca rápida de `status` e exclusão via `confirm-modal.js` chamando `deleteImovelWithPhotos()`. | Alterações de `destaque` e `status` persistem no `F5`; exclusão remove registro do Postgres e arquivos do Storage. |
| **T4.2** | `A3` | Criar `assets/js/admin/components/image-uploader.js` com drag-and-drop + seleção mobile, barra de progresso individual, retry em falha, badge *Capa* no índice `0`, botões `←`/`→`, legenda opcional e fila `pendingDeletes` (exclusão em 2 tempos AT3). | Subir múltiplas fotos gera WebP no Storage com `cacheControl` longo; remover foto e cancelar edição preserva a foto intacta no Storage. |
| **T4.3** | `A3` | Criar `assets/js/admin/views/form.js` (`/admin/novo` e `/admin/editar/:id`) com os 4 blocos do RF03, máscara BRL, `slug` automático editável, `uf` automática por cidade, diferenciais por tags, `beforeunload`, limpeza de uploads órfãos se cancelar cadastro novo e salvamento coordenado (Postgres primeiro → `removeStoragePaths(pendingDeletes)` depois). | Fluxo completo criar → editar → reordenar capa → remover foto → salvar funciona no desktop e no mobile (375 px) sem arquivos órfãos. |

---

### Etapa 5 — Integração no Site Público e Otimização de Carregamento
- **Responsável:** `A4 — Agente-Publico-Vitrine`
- **Dependências:** `T2.4` (pode rodar em paralelo à Etapa 4)

| Task | Agente | Descrição e Entregas | Critério de Aceite (Gate) |
|---|---|---|---|
| **T5.1** | `A4` | Integrar `listPublicImoveis()` em `index.html` com skeleton de 3 cards no loading, empty state (`VITRINE.VAZIO`), estado de erro com *Tentar novamente* e fallback para `PROPERTIES` somente se Supabase não estiver configurado. | Vitrine carrega dados reais ordenados por D3 (`disponivel` primeiro) sem erros no console. |
| **T5.2** | `A4` | Tornar dinâmicos os contadores de `VITRINE.FILTRO-CIDADES`, a contagem de fotos em `VITRINE.CARD.RODAPE`, os selos discretos de `Reservado`/`Vendido`, `HERO.BUSCA` (filtros e busca por código) e `DRAWER-CATALOGO`, aplicando `escapeHtml()` em todo texto vindo do banco. | Todos os filtros, contadores e buscas funcionam com os dados do Supabase; zero vulnerabilidade XSS em campos de texto. |
| **T5.3** | `A4` | Aplicar `loading="lazy"` e `decoding="async"` nas capas da vitrine (baixando apenas `imagens[0]` fora do modal) e adaptar `MODAL-IMOVEL.MOSAICO` + `LIGHTBOX` para galerias de 1 a N fotos (com overlay `+N fotos` na 5ª célula e `banheiros` exibido apenas se `> 0`). | DevTools Network confirma que apenas capas WebP carregam na entrada; modal e lightbox navegam todas as fotos de 1 a N corretamente. |

---

### Etapa 6 — QA Final, Limpeza do Base64, Trava do MCP e Documentação
- **Responsável:** `A5 — Agente-QA-Seguranca` + `A4` (limpeza) + Usuário (trava MCP)
- **Dependências:** Etapas 4 e 5 concluídas

| Task | Agente | Descrição e Entregas | Critério de Aceite (Gate) |
|---|---|---|---|
| **T6.1** | `A5` | Executar bateria de QA em **375 px**, **768 px** e **1280 px** (site público + `/admin`), validar `F5` em todas as subrotas `/admin/*`, testar RLS anônimo/autenticado, testar cadastro/edição/exclusão pelo fluxo mobile e conferir efeitos assinatura (`ESTILO.EFEITOS`). | Relatório de QA sem blockers; zero regressão visual ou de console. |
| **T6.2** | `A4` *(após aprovação dos imóveis reais no `/admin`)* | Remover o bloco legado `IMG_*` (base64) e dados demonstrativos de `index.html`. | Tamanho de `index.html` cai de ~1 MB para < 100 KB; site público opera 100% sobre o Supabase. |
| **T6.3** | `A5` | Atualizar `docs/nomenclatura.md` (registrando `ADMIN`, `ADMIN.LOGIN`, `ADMIN.LISTA`, `ADMIN.FORM`, `ADMIN.FOTOS`) e `docs/architecture.md`. | Documentação sincronizada com a estrutura real do repositório. |
| **T6.4** | Usuário / `A0` | Atualizar a URL do Supabase MCP na IDE para incluir `&read_only=true` (ou desativar o MCP) após o go-live e configurar *Site URL* no Supabase Auth. | Ambiente de produção protegido contra mutações acidentais via LLM. |

---

## 8. Paralelismo Recomendado na Execução

```text
Etapa 0 (Setup MCP + Auth manual)
   └─► Etapa 1 [A1: Supabase MCP]
          └─► Etapa 2 [A2: Core + WebP + vercel.json]
                 ├─► Etapa 3 [A3: Admin Shell + Auth] ──► Etapa 4 [A3: Admin CRUD + Uploader]
                 └─► Etapa 5 [A4: Site Público + Lazy/Mosaico]  (em paralelo com Etapas 3 e 4)
                                       │
                                       ▼
                        Etapa 6 [A5: QA + Docs + Limpeza Base64]
```

Seguindo essa ordem, `A3` (painel `/admin`) e `A4` (site público) trabalham em arquivos completamente separados após a Etapa 2, reduzindo o tempo total de entrega sem risco de conflito de merge.
