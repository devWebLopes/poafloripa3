# Arquitetura

## Visão geral

- **Site público:** `index.html` (arquivo único, sem build) com HTML semântico, Tailwind CDN, Lucide via CDN, CSS customizado (`ESTILO`) e JavaScript vanilla inline. A vitrine consome `listPublicImoveis()` do Supabase e mantém o bloco estático `PROPERTIES`/`IMG_*` como fallback durante a homologação (D6).
- **Painel administrativo (`/admin`):** SPA zero-build em `admin/index.html` + ES Modules em `assets/js/admin/**`, sem Vite/Next.js e sem `package.json`. Roteamento por History API e autenticação via Supabase Auth.
- **Backend:** Supabase (PostgreSQL com RLS, Storage público `imoveis-fotos` e Auth). Sem servidor próprio no projeto.
- **Deploy:** Vercel estática (`vercel.json` com `cleanUrls`, `trailingSlash: false` e rewrites de `/admin` e `/admin/(.*)` para `/admin/index.html`).
- **Decisões ratificadas:** [PRD v2](prd_painel_admin_imoveis_v2.md) (D1–D7 e AT1–AT5). O antigo `/api/public-config.js` foi descartado no MVP (AT2) e não há `seed.sql` de imagens (D6).

## Estrutura real de arquivos

```text
poafloripa3/
├── index.html                      # site público (HTML + CSS/JS inline + fallback legado)
├── admin/
│   └── index.html                  # shell da SPA /admin (noindex, nofollow; apenas caminhos /assets/...)
├── assets/
│   ├── img/                        # logos, favicons, fotos institucionais e fundos WebP
│   └── js/
│       ├── supabase-config.js      # config pública: SUPABASE_URL, SUPABASE_ANON_KEY, STORAGE_BUCKET (previsto em AT2/T1.3)
│       ├── supabase-client.js      # singleton @supabase/supabase-js v2 via esm.sh; isSupabaseConfigured()
│       ├── imoveis-service.js      # CRUD public.imoveis, ordenação D3, upload/remoção Storage, escapeHtml
│       ├── image-webp.js           # compressão client-side WebP <= 1600 px, fallback JPEG, limite 15 MB
│       └── admin/
│           ├── router.js           # History API: /admin, /admin/login, /admin/novo, /admin/editar/:id + guard de sessão
│           ├── auth.js             # Supabase Auth: getSession, signIn, signOut, onAuthStateChange
│           ├── components/
│           │   ├── image-uploader.js  # upload múltiplo/drag-and-drop, progresso, capa, reordenação, pendingDeletes
│           │   ├── toast.js           # notificações (somente textContent/createElement)
│           │   └── confirm-modal.js   # confirmação destrutiva acessível (Esc, foco, role=alertdialog)
│           └── views/
│               ├── login.js        # ADMIN.LOGIN
│               ├── list.js         # ADMIN.LISTA
│               └── form.js         # ADMIN.FORM (4 blocos + ADMIN.FOTOS)
├── supabase/
│   └── schema.sql                  # tabela public.imoveis, índices, trigger updated_at, RLS, bucket e policies
├── vercel.json                     # cleanUrls, trailingSlash:false, rewrites SPA do /admin
├── docs/                           # PRDs, arquitetura, nomenclatura, padrões e design system
├── plans/                          # planos numerados e relatórios de QA (ex.: qa-painel-admin.md)
├── skills/                         # habilidades técnicas
├── agents/                         # agentes especializados
└── README.md
```

> **Estado da configuração (atualizado em 22/12/2026):** `assets/js/supabase-config.js` foi criado (PRD v2, AT2/T1.3) exportando `SUPABASE_URL`, `SUPABASE_ANON_KEY` (chave pública publishable, nunca `service_role`) e `STORAGE_BUCKET = 'imoveis-fotos'`, resolvendo o bloqueio **B1** do QA. O `/admin` passa a autenticar e acessar o banco; o site público usa os dados dinâmicos quando há imóveis cadastrados e mantém o fallback estático quando a lista está vazia.

## Fluxo de dados e navegação

### 1. Site público (`index.html`)

1. No fim de `index.html`, um `<script type="module">` importa `listPublicImoveis`/`escapeHtml` de `/assets/js/imoveis-service.js` e `isSupabaseConfigured` de `/assets/js/supabase-client.js`.
2. Se `isSupabaseConfigured()` for `true`, executa `listPublicImoveis()` (limite de segurança de 100 registros, apenas `status <> 'oculto'`, ordenação D3: `disponivel` → `reservado` → `vendido`, depois `destaque DESC, created_at DESC`) e renderiza `VITRINE.GRADE`, contadores de `VITRINE.FILTRO-CIDADES`, `DRAWER-CATALOGO`, filtros de `HERO.BUSCA` e o `MODAL-IMOVEL` em memória.
3. Se o Supabase não estiver configurado, usa `PROPERTIES`/`IMG_*` estáticos (D6). Em erro de consulta mostra estado de erro com botão *Tentar novamente*; durante o carregamento exibe skeleton de 3 cards.
4. **Performance de imagens (AT4):** na vitrine cada card baixa apenas a capa (`imagens[0]` → `mainImage`) com `loading="lazy"` e `decoding="async"`. A galeria completa só é percorrida quando `openPropertyModal()` monta `MODAL-IMOVEL.MOSAICO` (1 a N fotos, overlay `+N fotos` na 5ª célula e navegação no `MODAL-IMOVEL.LIGHTBOX`).
5. **Sanitização:** todo texto vindo do banco passa por `escapeHtml()`/`escapeData()` antes de `innerHTML`, ou por `textContent` (títulos, preços, descrição, características, drawer, mosaico). A vitrine também reflete imediatamente alterações feitas no `/admin` ao recarregar, sem novo deploy.

### 2. Painel administrativo (`/admin`)

1. `admin/index.html` carrega `/assets/js/admin/router.js` como módulo; `<meta name="robots" content="noindex, nofollow">` mantém o painel fora de índice.
2. O router normaliza o caminho (`/admin/` → `/admin`), consulta `getSession()` e aplica o guard: rota protegida sem sessão → `/admin/login?redirect=<caminho interno>`; rota pública com sessão → `/admin` (ou `redirect` sanitizado); `F5` em qualquer subrota resolve pelos rewrites do `vercel.json`.
3. As views são carregadas por `import()` dinâmico:
   - `views/login.js` (`ADMIN.LOGIN`): `signIn()` por e-mail/senha via Supabase Auth, erros em pt-BR, toggle de senha e aviso quando o Supabase ainda não está configurado.
   - `views/list.js` (`ADMIN.LISTA`): `listAdminImoveis()` (todos os status, inclusive `oculto`), busca/filtros em memória, toggle otimista de `destaque` (`patchImovel()`), troca rápida de `status` e exclusão com `confirmDestructive()` + `deleteImovelWithPhotos()`.
   - `views/form.js` (`ADMIN.FORM`): cadastro em `/admin/novo` (UUID gerado via `crypto.randomUUID()` antes do upload) e edição em `/admin/editar/:id` (`getImovelById()`). Quatro blocos: Identificação, Localização e medidas, Detalhes, Fotos. Salvamento via `upsertImovel()` com tratamento do erro `23505` (código duplicado) e `beforeunload` quando há alterações não salvas.
4. `components/image-uploader.js` (`ADMIN.FOTOS`) comprime cada foto com `image-webp.js`, envia para o bucket `imoveis-fotos` com `cacheControl: '31536000'` e `upsert: false`, exibe progresso individual/retry, define a capa como índice `0` de `imagens`, permite reordenar (setas + drag-and-drop) e legenda.
5. **Exclusão em 2 tempos (AT3):** na edição, remover uma foto persistida apenas adiciona seu `path` a `pendingDeletes` (`image-uploader.js`). `form.js` só chama `removeStoragePaths(pendingDeletes)` **depois** do sucesso de `upsertImovel()` no Postgres; se o usuário cancelar, nada é apagado. No cadastro novo, uploads ainda não salvos da sessão são limpos ao cancelar/sair. Em `deleteImovelWithPhotos()` (exclusão do imóvel inteiro), o Storage é removido antes do `DELETE` no banco.

### 3. Supabase (Postgres, Storage e Auth)

- **`supabase/schema.sql`:** cria `public.imoveis` (somente venda, `finalidade = 'venda'`; `imagens jsonb` com `[{url, path, caption}]`, índice `0` = capa; `status` em `disponivel|reservado|vendido|oculto`; `destaque`), índices de listagem, trigger `trg_imoveis_updated_at`, RLS na tabela (leitura `anon` somente `status <> 'oculto'`; `authenticated` lê tudo e insere/atualiza/exclui), bucket público `imoveis-fotos` (5 MB; `image/webp`, `image/jpeg`, `image/png`) e policies de `storage.objects` (leitura pública; insert/update/delete somente `authenticated`).
- **Cliente:** `assets/js/supabase-client.js` carrega `/assets/js/supabase-config.js` por `import()` dinâmico, valida URL/chave e cria um singleton de `@supabase/supabase-js@2` via `https://esm.sh/@supabase/supabase-js@2` (`persistSession`, `autoRefreshToken`, `detectSessionInUrl`). A sessão do administrador fica no `localStorage` do navegador.
- **Segurança:** o front-end recebe apenas a chave pública `anon`/publishable; `service_role` nunca é usada no cliente. A proteção efetiva é RLS + Supabase Auth (usuário único do proprietário criado manualmente no Dashboard, com cadastro público desativado).
- **Storage:** caminhos `imoveis/{imovel_id}/{timestamp}-{nome}.webp` gerados por `buildPhotoPath()`; upload com `cacheControl: '31536000'` (1 ano, seguro pelo nome único por timestamp); leitura pública via `getPublicUrl()`.
- **Pré-requisitos externos (manuais/MCP):** projeto em `sa-east-1`, aplicar `supabase/schema.sql` via Supabase MCP, configurar bucket/policies, desativar cadastro público, criar usuário do proprietário e definir a *Site URL* do Auth na Vercel.

## Decisões

- Manter **sem build** (CDN + ES modules nativos `<script type="module">`).
- Imagens base64 → arquivos em `assets/img/` em WebP, com `loading="lazy"` e `width/height`. O bloco legado `IMG_*` de `index.html` permanece como fallback na homologação (D6) e deve ser removido após cadastrar os imóveis reais no `/admin` (T6.2).
- Estado global mínimo: lista filtrada + imóvel ativo.
- Funções chamadas por `onclick` inline devem ser expostas em `window` ou migradas para `addEventListener`.
- Tailwind CDN é aceitável para este escopo (o aviso de produção do CDN é conhecido e não é erro); se performance for crítica, migrar para build do Tailwind (decisão a registrar em plano).
- Desde a Onda 1 de 13/11/2026 (PRD em `docs/prd-alteracoes-site-2026-11-13.md`), o **drawer do catálogo não tem entrada no desktop**: é aberto apenas pelo botão "Menu" (`lg:hidden`), no mobile. Decisão D-04 registrada no plano 003.
- Desde 18/11/2026 existe a seção editorial `#duasCapitais` ("De Porto Alegre a Florianópolis") entre `#quemSomos` e `#contatoSection`, com texto sempre visível (D-07/D-09). Desde 21/11/2026 ela usa fundo fotográfico integral alternado (4 WebP em `assets/img/duas-capitais-*.webp`), crossfade, Ken Burns próprio, controles de pausa/seleção e `prefers-reduced-motion`, conforme [PRD](prd-secao-duas-capitais.md) e [plano 004](../plans/plan-004-prd-secao-duas-capitais.md). Implementação validada apenas em local/preview; produção pendente de D-DC-02/03/04.
- A marca do header e do rodapé é uma composição em texto + SVG inline ("Poa + casinha + Floripa", com "Imóveis" centralizado). O ativo final (SVG/PNG) substitui a composição sem mudar o layout.
- Desde 16/12/2026 cada parte do site tem código oficial em [nomenclatura.md](nomenclatura.md) (ex.: `TOPO`, `HERO.BUSCA`, `VITRINE.CARD.RODAPE`, `DUAS-CAPITAIS.CONTROLES`), e as áreas raiz do `index.html` carregam `data-part="..."` para localização direta (plano 007). O painel `/admin` entrou no mapa em 22/12/2026 com a área `ADMIN` e subpartes `ADMIN.LOGIN`, `ADMIN.LISTA`, `ADMIN.FORM`, `ADMIN.FOTOS` (mais `ADMIN.TOPO`, `ADMIN.ERRO` e blocos do formulário).
- Painel `/admin` (PRD v2): SPA zero-build com **caminhos absolutos** em `admin/index.html` e `assets/js/admin/**` (AT1); configuração pública estática em `/assets/js/supabase-config.js` em vez de `/api/public-config.js` (AT2); exclusão de fotos em 2 tempos (AT3); WebP com `cacheControl: '31536000'` e capa-only com `loading="lazy"` na vitrine (AT4); ordenação pública D3 (`disponivel` → `reservado` → `vendido`, depois `destaque DESC, created_at DESC`). Sem paginação no MVP (D7, limite de 100 registros por consulta).
- Leads (24/12/2026, [PRD](prd-leads-newsletter-atendimento.md)): tabela `public.leads` (discriminador `tipo`, colunas em PT-BR, RLS onde `anon` apenas insere e só o admin lê/atualiza/exclui), camada `assets/js/leads-service.js` (mesmo contrato `{ data, error }` do `imoveis-service.js`) e view `ADMIN.LEADS` em `/admin/leads`. `NEWSLETTER` e `MODAL-ATENDIMENTO` passam a gravar leads de forma assíncrona (com honeypot e consentimento LGPD — checkbox só no newsletter; legítimo interesse no modal).
