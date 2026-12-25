# PRD — Painel Administrativo de Imóveis (`/admin`) com Supabase

- **Produto:** Poa Floripa Imóveis
- **Documento:** Product Requirements Document (PRD)
- **Versão:** 1.0
- **Data:** 18/12/2026
- **Status:** Aguardando revisão e aprovação antes da implementação
- **Escopo de negócio:** Gestão de imóveis de médio e alto padrão **exclusivamente para venda** em Porto Alegre (RS) e Florianópolis (SC)
- **Relação com docs existentes:** Complementa e substitui a escolha de stack do [PRD de evolução](prd-evolucao-producao.md) especificamente pela decisão de adotar **painel próprio (`/admin`) + Supabase (PostgreSQL, Storage e Auth)**, preservando a arquitetura e identidade definidas em [architecture.md](architecture.md), [design-system.md](design-system.md), [code-standards.md](code-standards.md) e [nomenclatura.md](nomenclatura.md).

---

## 1. Contexto, Objetivo e Escopo

### 1.1 Problema a resolver
Atualmente, todo o catálogo da **Poa Floripa Imóveis** está embutido manualmente no bloco `DADOS` dentro de `index.html` (`const PROPERTIES` e constantes `IMG_*` em base64, resultando em um único arquivo de ~1 MB). Qualquer inclusão de imóvel, ajuste de preço, troca de foto ou baixa de imóvel vendido exige edição de código-fonte e novo deploy na Vercel.

### 1.2 Objetivo
Entregar um painel administrativo próprio em `/admin`, integrado ao **Supabase** (PostgreSQL + Storage + Auth), para que o proprietário — usuário não técnico, inclusive usando o celular — consiga:
1. Cadastrar novos imóveis com múltiplas fotos otimizadas automaticamente em **WebP**;
2. Editar preços, textos, características, status e destaque em tempo real;
3. Publicar ou ocultar imóveis no site público imediatamente, sem tocar em código nem acionar novo deploy.

### 1.3 O que entra no MVP
- Autenticação de administrador único via e-mail/senha no Supabase Auth (`/admin/login`), com cadastro público desativado.
- Listagem administrativa (`/admin`) com busca, filtro por status, toggle rápido de `destaque`, troca rápida de `status`, edição e exclusão com confirmação.
- Formulário mobile-first de criação e edição (`/admin/novo` e `/admin/editar/:id`) com geração automática de `slug` e validações em português.
- Upload múltiplo de fotos com compressão client-side para WebP (máx. 1600 px), preview em grade, barra de progresso, definição de capa (índice `0`), reordenação e exclusão sincronizada com o Supabase Storage (`imoveis-fotos`).
- Integração de leitura dinâmica no site público (`VITRINE`, `HERO.BUSCA`, `MODAL-IMOVEL`, `DRAWER-CATALOGO`) com estados de carregamento (skeleton), estado vazio e fallback resiliente, mantendo intactos o layout, os efeitos visuais (`ESTILO.EFEITOS`) e a regra **somente venda**.

### 1.4 Fora de escopo (evolução futura)
- Múltiplos perfis de usuário / RBAC (corretores, editores, aprovadores) e trilha de auditoria detalhada.
- CRM de leads, funil de atendimento ou persistência de formulários (`MODAL-ATENDIMENTO` e `NEWSLETTER`).
- Integrações com WhatsApp API, n8n, portais imobiliários (ZAP, VivaReal, OLX) ou webhooks.
- Páginas individuais indexáveis por imóvel (`/imoveis/:slug`) com SSR/SSG — no MVP o site público mantém a experiência atual em `MODAL-IMOVEL` (a coluna `slug` já nasce pronta no banco para essa evolução).
- Locação/temporada (o negócio segue estritamente **somente venda**).
- Importação/exportação em lote via planilha (CSV/Excel) e edição avançada de fotos (recorte/filtros).

---

## 2. Diagnóstico da Estrutura Atual e Estratégia de Migração

### 2.1 Diagnóstico do repositório
A inspeção do repositório revelou pontos críticos que diferem de um projeto SPA com bundler:

| Dimensão | Estado real encontrado no repositório |
|---|---|
| **Stack e bundler** | **Não usa Vite nem Next.js.** Não há `package.json`, `node_modules` ou etapa de build. É um site estático puro: `index.html` (1.825 linhas), Tailwind CSS via CDN (`cdn.tailwindcss.com`), Lucide Icons via CDN (`unpkg.com/lucide@latest`), Google Fonts e JavaScript Vanilla inline. |
| **Rotas e deploy** | Hospedado na Vercel como site estático. Possui `vercel.json` na raiz com `version: 2`, `cleanUrls: true` e `trailingSlash: false` (sem `rewrites` atualmente). |
| **Base de imóveis (`DADOS`)** | `const PROPERTIES` em `index.html` (linhas 1092–1327), contendo **6 imóveis estáticos** (3 em Porto Alegre: `149240`, `309120`, `518900`; 3 em Florianópolis: `204810`, `412500`, `624300`). |
| **Imagens atuais (`DADOS`)** | 8 strings JPEG em **base64** (`IMG_PONTE_FLORIPA`, `IMG_POA_GASOMETRO`, `IMG_SOBRADO_POA`, `IMG_COB_FLORIPA`, `IMG_APTO_BC`, `IMG_CHALE_GRAMADO`, `IMG_APTO_ITAPEMA`, `IMG_MANSAO_POA` em `index.html` linhas 1076–1083). Apenas as fotos da seção `DUAS-CAPITAIS` e logos/favicons estão em `assets/img/`. |
| **Renderização pública** | `renderProperties(list)` (`VITRINE.GRADE` `#propertiesGrid`), `applySearchFilters()` e `searchByCode()` (`HERO.BUSCA`), `filterByCityQuick()` (`VITRINE.FILTRO-CIDADES`), `openPropertyModal(propId)` (`MODAL-IMOVEL`), `populateCatalogDrawer()` (`DRAWER-CATALOGO`). |
| **Contadores e textos fixos** | Em `VITRINE.FILTRO-CIDADES` (`index.html` linhas 553–561), os contadores `Todos (6)`, `Porto Alegre (3)` e `Florianópolis (3)` estão fixos no HTML. Em `VITRINE.CARD.RODAPE` (linha 1398), o texto `"Ver detalhes e 5 fotos →"` é fixo. |
| **Taxonomia de tipos** | Em `HERO.BUSCA.COMPLETA` (`#filterType`, linhas 469–479) e `skills/catalogo-imoveis.md`, os valores internos válidos são exatamente: `Sobrado`, `Cobertura`, `Apartamento`, `Condomínio`, `Casa`, `Terreno`, `Sala Comercial`, `Loja`. |
| **Identidade visual (`ESTILO`)** | Site predominantemente **minimalista claro** (`#FFFFFF`, `#F9F9F8`, borda `#EAEAEA`, texto `#18181B`, muted `#71717A`) com acentos **Azul Piscina / Ciano** (`pool: #00B4D8`, `pool-secondary: #007791`, `pool-light: #EBF9FC`, `pool-bar: #12B8D8` exclusivo do `TOPO`) e **Dark Navy / Petróleo** (`pool-deep: #072A36`, `pool-abyss: #041B24`) no Hero, Rodapé, Lightbox e na seção `DUAS-CAPITAIS` (que usa **glassmorphism** `.dc-glass-card` com `rgba(7,42,54,0.46)` + `backdrop-filter: blur(12px)`). Fontes: `Cormorant Garamond` (`font-serif`) e `Plus Jakarta Sans` (`font-sans`). Não existe componente de Toast hoje (apenas alertas inline `#visitSuccessFeedback` e `#newsletterFeedback`). |

### 2.2 Arquivos reais do repositório que serão impactados

| Arquivo / Pasta | Tipo de mudança | Motivo |
|---|---|---|
| `index.html` | Alteração pontual | Consumir catálogo do Supabase em `VITRINE`, `HERO.BUSCA`, `MODAL-IMOVEL` e `DRAWER-CATALOGO`; tornar dinâmicos os contadores em `VITRINE.FILTRO-CIDADES` e a contagem de fotos em `VITRINE.CARD.RODAPE`; adaptar `.auxiliadora-mosaic` (`MODAL-IMOVEL.MOSAICO`) para galerias com 1 a N fotos; manter fallback seguro para `PROPERTIES` estático caso o banco ainda não esteja configurado/populado. |
| `vercel.json` | Alteração pontual | Adicionar regra de `rewrites` para que `/admin`, `/admin/login`, `/admin/novo` e `/admin/editar/:id` sejam servidos pela SPA administrativa `/admin/index.html`. |
| `api/public-config.js` *(novo)* | Novo arquivo (Vercel Function leve) | Expor de forma limpa `SUPABASE_URL` e `SUPABASE_ANON_KEY` a partir das Environment Variables da Vercel sem precisar de bundler (`VITE_`/`NEXT_PUBLIC_`), com cache HTTP curto. *(Alternativa sem function descrita na Seção 5.2 e 8.)* |
| `admin/index.html` *(novo)* | Novo arquivo | Entrada da SPA do painel administrativo (`ADMIN`), reutilizando os mesmos tokens Tailwind (`ESTILO.CORES`, `ESTILO.TIPOGRAFIA`) e Lucide Icons. |
| `assets/js/supabase-client.js` *(novo)* | Novo arquivo (ES Module) | Inicialização única do cliente `@supabase/supabase-js` v2 via CDN ESM (`esm.sh`), compartilhado entre o site público e `/admin`. |
| `assets/js/imoveis-service.js` *(novo)* | Novo arquivo (ES Module) | Camada de acesso a dados (CRUD em `public.imoveis`, mapeamento banco ↔ modelo da UI, upload/exclusão no bucket `imoveis-fotos`). |
| `assets/js/image-webp.js` *(novo)* | Novo arquivo (ES Module) | Pipeline client-side de redimensionamento (máx. 1600 px) e conversão para WebP via Canvas API / `createImageBitmap`. |
| `assets/js/admin/` *(nova pasta)* | Novos arquivos (ES Modules) | `router.js`, `auth.js`, `views/login.js`, `views/list.js`, `views/form.js`, `components/image-uploader.js`, `components/toast.js`, `components/confirm-modal.js`. |
| `supabase/schema.sql` e `supabase/seed.sql` *(novos)* | Novos arquivos (documentação/SQL) | Scripts versionados para criação da tabela, índices, RLS, políticas de Storage e carga inicial opcional dos 6 imóveis atuais. |
| `docs/nomenclatura.md` e `docs/architecture.md` | Atualização na entrega | Registrar a nova área `ADMIN` (`ADMIN.LOGIN`, `ADMIN.LISTA`, `ADMIN.FORM`, `ADMIN.FOTOS`) e atualizar o mapa estrutural (regra 9 e 10 de `AGENTS.md`). |

### 2.3 Estratégia de migração dos 6 imóveis estáticos (zero downtime)
Para garantir que o site público **nunca quebre** enquanto o Supabase não estiver configurado ou populado:

1. **Mapeamento de campos (`PROPERTIES` → `public.imoveis`)**:
   - `id` (`'149240'`) → `codigo` (`'149240'`), gerando novo `id` UUID no banco.
   - `purpose` (`'venda'`) → `finalidade` (`'venda'`).
   - `type`, `city`, `state`, `neighborhood`, `title`, `price` → `tipo`, `cidade`, `uf`, `bairro`, `titulo`, `preco`.
   - `condo`, `iptu` → `condominio`, `iptu` (mantidos no schema para não quebrar `MODAL-IMOVEL.LATERAL`).
   - `totalArea`, `area` → `area_total`, `area` (mantendo ambos os números exibidos em `VITRINE.CARD.METRICAS` e `MODAL-IMOVEL.INFO`).
   - `bedrooms`, `suites`, `parking` → `dormitorios`, `suites`, `vagas` (`banheiros` inicia como `NULL` ou igual a `suites + 1` na migração).
   - `description` (`string[]`) → `descricao` (`text`, parágrafos separados por `\n\n`).
   - `features` (`string[]`) → `diferenciais` (`text[]`).
   - `gallery` (5 itens base64 + `caption`) → convertidos para WebP, enviados ao bucket `imoveis-fotos` em `imoveis/{imovel_id}/...webp` e salvos em `imagens` (`jsonb`) como `[{ "url": "...", "path": "...", "caption": "..." }]`, garantindo que o índice `0` seja a capa (`mainImage`).
   - `createdOrder` → substituído por `destaque` (`boolean`) + `created_at` (`timestamptz`).
2. **Fallback resiliente na transição**:
   - O carregador público consulta `public.imoveis` no Supabase.
   - **Caso o Supabase ainda não tenha credenciais configuradas** (`SUPABASE_URL` vazia), o site renderiza automaticamente o array estático `PROPERTIES` atual como fallback silencioso (com aviso discreto apenas em ambiente local).
   - **Caso o Supabase esteja configurado e responda com 0 imóveis**, o site exibe o *empty state* real (não mistura dados demonstrativos com produção).
   - **Caso ocorra erro de rede/timeout**, o site exibe mensagem amigável com botão *"Tentar novamente"* (e opção de fallback configurável durante a fase de homologação).
3. **Seed inicial controlada**:
   - Os 6 registros atuais são demonstrativos. O script `supabase/seed.sql` (ou um botão/script auxiliar de importação) ficará disponível caso o proprietário deseje pré-popular o banco para testes; a recomendação é cadastrar os imóveis reais diretamente pelo `/admin` antes do go-live e remover o bloco base64 de `index.html` na Fase 4 após validação.

---

## 3. Arquitetura Técnica (Supabase)

### 3.1 Tabela `public.imoveis`

O schema abaixo atende integralmente aos campos exigidos e inclui os campos já exibidos em `VITRINE.CARD` e `MODAL-IMOVEL` (`uf`, `area_total`, `condominio`, `iptu`) como opcionais para preservar 100% da interface pública atual sem regressão:

```sql
-- Extensão para UUID (já habilitada por padrão no Supabase)
create extension if not exists pgcrypto;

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
  condominio   text,                                -- ex.: 'R$ 1.890' ou 'Isento'
  iptu         text,                                -- ex.: 'R$ 680' ou 'Isento'
  area         numeric(10, 2) not null check (area >= 0),       -- área privativa (m²)
  area_total   numeric(10, 2) check (area_total >= 0),          -- área total (m²), opcional
  dormitorios  smallint not null default 0 check (dormitorios >= 0),
  suites       smallint not null default 0 check (suites >= 0),
  banheiros    smallint not null default 0 check (banheiros >= 0),
  vagas        smallint not null default 0 check (vagas >= 0),
  descricao    text not null default '',            -- parágrafos separados por linha em branco
  diferenciais text[] not null default '{}',        -- lista de itens para MODAL-IMOVEL.CARACTERISTICAS
  imagens      jsonb not null default '[]'::jsonb,  -- [{ "url": "...", "path": "...", "caption": "..." }]; índice 0 = capa
  status       text not null default 'disponivel' check (
                 status in ('disponivel', 'reservado', 'vendido', 'oculto')
               ),
  destaque     boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Índices para filtros públicos e painel admin
create index if not exists idx_imoveis_public_list
  on public.imoveis (destaque desc, created_at desc)
  where status <> 'oculto';

create index if not exists idx_imoveis_cidade_tipo
  on public.imoveis (cidade, tipo)
  where status <> 'oculto';

create index if not exists idx_imoveis_status
  on public.imoveis (status);

-- Trigger para atualizar updated_at automaticamente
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
```

**Contrato do campo `imagens` (`jsonb`):**
```json
[
  {
    "url": "https://<project>.supabase.co/storage/v1/object/public/imoveis-fotos/imoveis/<imovel_id>/1734500000000-fachada.webp",
    "path": "imoveis/<imovel_id>/1734500000000-fachada.webp",
    "caption": "Fachada contemporânea"
  }
]
```
- O elemento de **índice `0`** é sempre a **foto de capa** exibida em `VITRINE.CARD.FOTO` e na célula principal de `MODAL-IMOVEL.MOSAICO`.
- `caption` é opcional (quando omitida, a UI usa o título do imóvel como `alt` acessível).

### 3.2 RLS (Row Level Security) em `public.imoveis`

```sql
alter table public.imoveis enable row level security;

-- Leitura pública: apenas imóveis não ocultos
create policy "Leitura publica de imoveis visiveis"
on public.imoveis
for select
to anon
using (status <> 'oculto');

-- Leitura completa para usuário autenticado (admin vê inclusive ocultos)
create policy "Admin le todos os imoveis"
on public.imoveis
for select
to authenticated
using (true);

-- Inserção, atualização e exclusão restritas a autenticados
create policy "Admin insere imoveis"
on public.imoveis
for insert
to authenticated
with check (true);

create policy "Admin atualiza imoveis"
on public.imoveis
for update
to authenticated
using (true)
with check (true);

create policy "Admin exclui imoveis"
on public.imoveis
for delete
to authenticated
using (true);
```

### 3.3 Storage (`imoveis-fotos`) e limpeza de órfãos
- **Bucket:** `imoveis-fotos` com `public = true` (leitura pública via CDN do Supabase Storage sem precisar de URL assinada; escrita/atualização/exclusão restrita a `authenticated`).
- **Convenção de path:**
  `imoveis/{imovel_id}/{timestamp}-{nome-sanitizado}.webp`
  - Para novos imóveis (`/admin/novo`), o front-end gera previamente um `imovel_id` UUID (`crypto.randomUUID()`) e envia esse mesmo `id` no `INSERT`, evitando pastas temporárias e movimentação de arquivos.
  - `nome-sanitizado`: minúsculas, sem acentos, espaços trocados por `-`, apenas `[a-z0-9-]`, truncado em ~40 caracteres.
- **Políticas de Storage (`storage.objects`):**
  ```sql
  -- Leitura pública das fotos do bucket imoveis-fotos
  create policy "Leitura publica imoveis-fotos"
  on storage.objects
  for select
  to public
  using (bucket_id = 'imoveis-fotos');

  -- Upload, atualização e exclusão somente para autenticados
  create policy "Admin envia imoveis-fotos"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'imoveis-fotos');

  create policy "Admin atualiza imoveis-fotos"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'imoveis-fotos');

  create policy "Admin exclui imoveis-fotos"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'imoveis-fotos');
  ```
- **Política de limpeza de arquivos órfãos:**
  1. **Ao remover uma foto na edição:** a exclusão no Storage ocorre após confirmação do usuário; primeiro remove do array `imagens` (ou marca para remoção no salvar, ver regra abaixo) e chama `supabase.storage.from('imoveis-fotos').remove([photo.path])`.
  2. **Ao cancelar um cadastro novo (`/admin/novo`) com fotos já enviadas:** o painel rastreia os `paths` enviados naquela sessão e oferece/executa a remoção desses arquivos no Storage se o usuário abandonar sem salvar.
  3. **Ao excluir um imóvel inteiro (`/admin`):** o front-end coleta todos os `path` de `imovel.imagens`, remove os arquivos do Storage via `remove(paths)` e em seguida executa `DELETE` na tabela `public.imoveis`. Se a remoção no Storage falhar parcialmente, registra alerta no console/toast sem deixar o imóvel fantasma no banco (e permite limpeza manual pela pasta `imoveis/{imovel_id}/`).

### 3.4 Autenticação (Supabase Auth)
- Provedor: **Email + Password** (`supabase.auth.signInWithPassword`).
- **Cadastro público desativado** no painel do Supabase (*Authentication → Providers → Email → Disable "Allow new users to sign up"*).
- A conta do proprietário é criada manualmente pelo administrador técnico no Dashboard do Supabase (*Authentication → Users → Add user* com *Auto Confirm User*).
- Sessão persistida automaticamente pelo SDK (`persistSession: true`, `autoRefreshToken: true`).

---

## 4. Requisitos Funcionais

### RF01 — Autenticação (`/admin/login`)
- **Tela de login** com logo oficial (`assets/img/logo-poa-floripa-imoveis.png`), campos *E-mail* e *Senha*, botão *"Entrar"* com estado de carregamento e mensagens de erro traduzidas para português (ex.: *"E-mail ou senha incorretos."*, *"Sem conexão com o servidor."*).
- **Persistência de sessão:** ao recarregar `/admin`, `/admin/novo` ou `/admin/editar/:id`, o roteador verifica `supabase.auth.getSession()` antes de renderizar a view.
- **Proteção de rotas `/admin/*`:** qualquer acesso não autenticado redireciona para `/admin/login`; usuário autenticado que acessa `/admin/login` é redirecionado para `/admin`.
- **Listener de expiração:** `supabase.auth.onAuthStateChange` redireciona para `/admin/login` caso a sessão expire ou seja encerrada.
- **Logout:** botão *"Sair"* visível no cabeçalho do painel chama `supabase.auth.signOut()` e limpa o estado local.

### RF02 — Listagem Administrativa (`/admin`)
- **Cabeçalho da lista:** botão primário *"+ Novo imóvel"*, link discreto *"Ver site público ↗"* e botão *"Sair"*.
- **Filtros e busca:**
  - Campo de busca instantânea por **título**, **código** ou **bairro** (case-insensitive, sem acento).
  - Filtro por **status**: *Todos*, *Disponível*, *Reservado*, *Vendido*, *Oculto* (com contagem por status).
  - Filtro rápido opcional por **cidade** (*Todas*, *Porto Alegre*, *Florianópolis*).
- **Card / Linha de cada imóvel:**
  - Miniatura da foto de capa (`imagens[0].url` ou placeholder sóbrio se sem foto).
  - Código, título, cidade/bairro, tipo e preço formatado em BRL (`Intl.NumberFormat('pt-BR')`).
  - **Toggle rápido de `destaque`** (estrela/switch com atualização otimista + feedback em toast e rollback em caso de erro).
  - **Seletor rápido de `status`** (`disponivel`, `reservado`, `vendido`, `oculto`) com badge colorido semântico e salvamento imediato.
  - Ações: **Editar** (`/admin/editar/:id`) e **Excluir** (abre modal de confirmação exibindo código e título do imóvel, exigindo clique explícito em *"Excluir definitivamente"* antes de remover fotos do Storage e o registro no banco).
- **Estados:** skeleton durante carregamento, estado vazio com CTA *"+ Cadastrar primeiro imóvel"* e estado de erro com botão *"Tentar novamente"*.

### RF03 — Cadastro e Edição (`/admin/novo` e `/admin/editar/:id`)
Formulário organizado em **4 blocos visuais claros** (os 3 blocos de dados + bloco de fotos do RF04):

1. **Bloco 1 — Identificação**
   - `código` (obrigatório, único; ex.: `149240`)
   - `título` (obrigatório; ex.: `Cobertura com vista panorâmica na Lagoa da Conceição - 340m²`)
   - `slug` (gerado automaticamente a partir de `{codigo}-{titulo}` sanitizado; editável manualmente com trava para não sobrescrever após edição manual)
   - `finalidade` (fixo em **Venda**, exibido como campo travado/somente leitura para respeitar a regra de negócio)
   - `tipo` (`<select>` com exatamente as 8 categorias oficiais de `HERO.BUSCA.COMPLETA`: `Sobrado`, `Cobertura`, `Apartamento`, `Condomínio`, `Casa`, `Terreno`, `Sala Comercial`, `Loja`)
   - `status` (`disponivel`, `reservado`, `vendido`, `oculto`) e checkbox/switch `destaque`

2. **Bloco 2 — Localização e medidas**
   - `cidade` (`Porto Alegre` ou `Florianópolis` — seleciona automaticamente `uf`: `RS` ou `SC`)
   - `bairro` (obrigatório)
   - `preço` (obrigatório, máscara monetária BRL no input, salvo como `numeric`)
   - `condomínio` e `iptu` (opcionais, texto curto como `R$ 1.890` ou `Isento`, para manter `MODAL-IMOVEL.LATERAL` completo)
   - `área privativa (m²)` (obrigatória) e `área total (m²)` (opcional)
   - `dormitórios`, `suítes`, `banheiros`, `vagas` (inteiros ≥ 0)

3. **Bloco 3 — Detalhes**
   - `descrição` (`<textarea>` multilinha com dica: *"Separe parágrafos com uma linha em branco"*).
   - `diferenciais` (lista editável: adicionar item com Enter ou botão *"+ Adicionar"*, remover item com `×`, além de suporte a colar vários itens um por linha).

4. **Bloco 4 — Fotos do imóvel (RF04)** — integrado no mesmo fluxo, abaixo ou em seção dedicada com contador de fotos.

- **Validações em português:**
  - Campos obrigatórios destacados com borda de erro e mensagem abaixo do campo.
  - Tratamento específico de erro `23505` (unique violation do PostgreSQL) para `codigo` ou `slug` duplicado: *"Já existe um imóvel cadastrado com este código."*
  - Verificação de números negativos e alerta suave (não bloqueante para `oculto`, configurável para `disponivel`) se o imóvel tiver menos de 1 foto.
- **Feedback visual:** botão *"Salvar imóvel"* desabilitado com spinner durante envio, toast de sucesso/erro e redirecionamento opcional para `/admin` (ou permanência na edição).

### RF04 — Gestão de Imagens
- **Seleção e upload múltiplo:** área de *drag-and-drop* no desktop + botão grande acessível no mobile (`<input type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple>`), permitindo escolher várias fotos direto da galeria do celular.
- **Compressão client-side para WebP:**
  - Antes do upload, cada imagem é decodificada no navegador, redimensionada proporcionalmente para **máximo de 1600 px** no maior lado (sem ampliar fotos menores) e codificada em `image/webp` (qualidade `0.82`).
  - Fallbacks: se o navegador não suportar `toBlob('image/webp')` (casos raros em iOS antigo), faz fallback para `image/jpeg` qualidade `0.85` e avisa no log técnico; arquivos acima de 15 MB antes da compressão são rejeitados com mensagem clara.
  - Como a imagem é redesenhada no `<canvas>`, metadados EXIF sensíveis (como GPS) são removidos automaticamente e a orientação da câmera do celular é corrigida.
- **Progresso individual e em lote:** cada arquivo em envio exibe card com miniatura local, status (*Comprimindo…* → *Enviando…* → *Concluído* ou *Erro com botão Tentar novamente*).
- **Preview em grade e gestão da galeria:**
  - Badge **"Capa"** destacado na foto de índice `0`.
  - Botão **"Definir como capa"** nas demais fotos (move o item para o índice `0`).
  - **Reordenação:** drag-and-drop no desktop + botões de seta **`←` / `→`** em cada miniatura (essencial para usabilidade no celular sem depender de gestos difíceis).
  - Campo opcional de **legenda** por foto (para alimentar `MODAL-IMOVEL.MOSAICO` e `MODAL-IMOVEL.LIGHTBOX`).
  - **Exclusão de foto:** botão de lixeira com confirmação rápida; remove da lista e exclui o arquivo correspondente no bucket `imoveis-fotos` (em imóveis já salvos, persiste imediatamente ou sincroniza ao salvar — recomendação: persistir a atualização de `imagens` junto à remoção do Storage para evitar divergência se o usuário fechar a aba).

### RF05 — Consumo no Site Público
Mantém intactos o layout, as animações (`ESTILO.EFEITOS`) e a estrutura de `index.html`, evoluindo apenas a fonte de dados:
- **Consulta pública:** `SELECT * FROM public.imoveis WHERE status <> 'oculto' ORDER BY destaque DESC, created_at DESC`.
- **Badge de status na vitrine:** imóveis com `status = 'reservado'` ou `'vendido'` continuam visíveis (pois a RLS libera `status <> 'oculto'`), podendo exibir um selo sóbrio em `VITRINE.CARD.RODAPE` (ex.: *"Reservado"* / *"Vendido"*) sem poluir a fotografia pura (`VITRINE.CARD.FOTO`).
- **Estados de interface em `VITRINE.GRADE` (`#propertiesGrid`):**
  - **Loading (Skeleton):** 3 cards skeleton minimalistas (`animate-pulse`, proporção idêntica ao `.sarda-card`) enquanto a requisição ao Supabase está em andamento.
  - **Empty state:** reaproveita `VITRINE.VAZIO` quando não há resultados para o filtro ou quando não há imóveis publicados.
  - **Erro amigável:** card discreto com mensagem em português (*"Não foi possível carregar os imóveis no momento."*) e botão *"Tentar novamente"*.
- **Sincronização com os demais componentes públicos:**
  - `VITRINE.FILTRO-CIDADES`: recalcular dinamicamente `Todos (N)`, `Porto Alegre (N)` e `Florianópolis (N)` a partir da lista carregada.
  - `HERO.BUSCA.COMPLETA` e `HERO.BUSCA.CODIGO`: filtram a lista carregada em memória; ordenação *"Mais recentes"* respeita `destaque DESC, created_at DESC`; *"Menor valor"* e *"Maior valor"* ordenam por `preco`.
  - `VITRINE.CARD.RODAPE`: exibir contagem dinâmica de fotos (`"Ver detalhes e N fotos →"` ou `"Ver detalhes →"`).
  - `MODAL-IMOVEL.MOSAICO`: adaptar o grid `.auxiliadora-mosaic` para 1, 2, 3, 4, 5 ou mais fotos (acima de 5, exibir overlay `"+N fotos"` na 5ª célula e permitir navegar por todas as fotos no `MODAL-IMOVEL.LIGHTBOX` com botões Anterior/Próxima).
  - `DRAWER-CATALOGO`: `populateCatalogDrawer()` passa a usar a lista dinâmica carregada do Supabase.

---

## 5. Requisitos Não Funcionais e UX

### 5.1 UX, Idioma e Identidade Visual
- **100% em português (pt-BR):** labels, placeholders, validações, confirmações, toasts e mensagens de erro do Supabase traduzidas.
- **Mobile-first:** alvos de toque ≥ 44×44 px, layout em coluna única no mobile, barra de ações fixa no rodapé do formulário em telas pequenas (*Cancelar* / *Salvar imóvel*), reordenação de fotos por botões além de drag-and-drop.
- **Fidelidade ao Design System (`docs/design-system.md` e `ESTILO`):**
  - **Tipografia:** `Cormorant Garamond` (`font-serif`) nos títulos de página/seção e valores monetários; `Plus Jakarta Sans` (`font-sans`) nos campos, tabelas e rótulos em caixa-alta (`tracking-[0.14–0.18em]`).
  - **Paleta:**
    - Tela de login (`/admin/login`) e barra/sidebar do painel em **Dark Navy / Petróleo** (`pool-abyss: #041B24`, `pool-deep: #072A36`) com cartão em **glassmorphism** (`.dc-glass-card`: `rgba(7,42,54,0.54)`, `backdrop-filter: blur(12px)`, borda `rgba(255,255,255,0.2)`), acentos em **Ciano / Azul Piscina** (`pool: #00B4D8`).
    - Área interna de formulários e listagem em contraste limpo (`minimal-offwhite: #F9F9F8` + cards `#FFFFFF` + borda `#EAEAEA` + acento `pool` / `pool-secondary: #007791`), garantindo leitura confortável sob sol no celular e consistência direta com `HERO.BUSCA`, `VITRINE.CARD` e `MODAL-ATENDIMENTO`.
  - **Componentes novos reutilizáveis no `/admin`:** sistema de **Toasts** (sucesso/erro/aviso), **Modal de confirmação destrutiva** (com `Esc` e foco gerenciado), **Badges de status** (`disponivel` verde-esmeralda discreto, `reservado` âmbar, `vendido` cinza-chumbo, `oculto` borda tracejada).
- **Acessibilidade (`docs/code-standards.md`):** contraste AA nos formulários e botões, `label for` em todos os campos, foco visível (`focus:border-pool`, `focus-visible:outline`), suporte a `Esc` em modais e `prefers-reduced-motion`.

### 5.2 Variáveis de Ambiente e Roteamento SPA (`vercel.json`)
Como o repositório **não possui bundler (nem Vite, nem Next.js)**, o tratamento de variáveis de ambiente segue a arquitetura real do projeto:

- **Abordagem recomendada (Zero-build + Vercel Serverless Function `/api/public-config.js`):**
  - Variáveis configuradas na Vercel (sem prefixo `VITE_` ou `NEXT_PUBLIC_`, pois rodam no runtime Node da Vercel Function):
    - `SUPABASE_URL` — URL do projeto Supabase (ex.: `https://xxxx.supabase.co`)
    - `SUPABASE_ANON_KEY` — Chave pública `anon` (publishable key) do Supabase
  - O arquivo `/api/public-config.js` retorna JSON `{ supabaseUrl, supabaseAnonKey }` com `Cache-Control: public, max-age=300`.
  - Para testes locais com `npx serve .` (sem Vercel CLI), suporta fallback para um arquivo local opcional não versionado (`assets/js/config.local.js`, listado no `.gitignore`).
  - *(Nota: caso o usuário opte na Seção 8 por migrar para Vite, os nomes passam a ser `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.)*

- **Regra de rewrite SPA em `vercel.json`:**
  ```json
  {
    "version": 2,
    "cleanUrls": true,
    "trailingSlash": false,
    "rewrites": [
      { "source": "/admin", "destination": "/admin/index.html" },
      { "source": "/admin/(.*)", "destination": "/admin/index.html" }
    ]
  }
  ```
  - Garante que recarregar `/admin/login`, `/admin/novo` ou `/admin/editar/<uuid>` diretamente no navegador não retorne `404` na Vercel.
  - Em `admin/index.html`, adicionar `<meta name="robots" content="noindex, nofollow" />` para impedir indexação do painel no Google.

### 5.3 Segurança Básica
- **Zero `service_role` no front-end:** apenas `SUPABASE_ANON_KEY` (segura para uso público quando combinada com RLS estrito).
- **Proteção real no banco e Storage:** mesmo que alguém inspecione o JS do `/admin`, sem JWT válido do Supabase Auth não consegue ler imóveis `oculto`, nem inserir/alterar/excluir registros ou arquivos.
- **Sanitização contra XSS:** toda string vinda do banco (`titulo`, `bairro`, `descricao`, `diferenciais`, `caption`) deve ser inserida via `textContent` ou função `escapeHtml()` antes de qualquer `innerHTML` (conforme `docs/code-standards.md`).
- **Proteção contra exclusão acidental:** confirmação explícita com nome/código do imóvel antes de excluir imóvel ou foto; aviso `beforeunload` se houver alterações não salvas no formulário.

---

## 6. Checklist de Configuração Externa (Manual)

Passos que o proprietário / responsável técnico precisará executar manualmente fora do código:

### 6.1 No painel do Supabase (`supabase.com`)
- [ ] **1. Criar projeto:** criar um projeto gratuito/Pro no Supabase (região recomendada: `South America (São Paulo)` — `sa-east-1` para menor latência em POA e Floripa).
- [ ] **2. Copiar credenciais:** em *Project Settings → API*, anotar **Project URL** (`SUPABASE_URL`) e **anon / publishable key** (`SUPABASE_ANON_KEY`). **Nunca** copiar `service_role` para o front-end.
- [ ] **3. Criar tabela, índices, trigger e RLS:** abrir *SQL Editor*, colar e executar `supabase/schema.sql` (conforme Seção 3.1 e 3.2).
- [ ] **4. Criar bucket de fotos:** em *Storage → New bucket*, criar o bucket **`imoveis-fotos`**, marcar **Public bucket = ON** e configurar limite de tamanho por arquivo (ex.: 5 MB, já que o front-end envia WebP comprimido) e MIME types permitidos (`image/webp`, `image/jpeg`, `image/png`).
- [ ] **5. Aplicar policies de Storage:** no *SQL Editor* (ou em *Storage → Policies*), executar as 4 policies da Seção 3.3 para `imoveis-fotos`.
- [ ] **6. Desativar cadastro público:** em *Authentication → Providers → Email* (ou *Sign In / Providers*), desativar **"Allow new users to sign up"** e salvar.
- [ ] **7. Criar usuário do proprietário:** em *Authentication → Users → Add user → Create new user*, informar o e-mail e uma senha forte do proprietário e marcar **"Auto Confirm User"**.
- [ ] **8. Configurar URLs de Auth (boa prática):** em *Authentication → URL Configuration*, definir *Site URL* com o domínio de produção na Vercel.

### 6.2 Na Vercel (`vercel.com`)
- [ ] **9. Cadastrar Environment Variables:** em *Project Settings → Environment Variables*, adicionar para *Production*, *Preview* e *Development*:
  - `SUPABASE_URL` = Project URL do Supabase
  - `SUPABASE_ANON_KEY` = Chave `anon` do Supabase
- [ ] **10. Redeploy:** após o merge do código da implementação, fazer deploy (ou Preview Deploy primeiro) para ativar `/api/public-config.js` e os `rewrites` do `vercel.json`.

---

## 7. Plano de Implementação em Fases e Critérios de Aceite

Cada fase gera uma entrega pequena, revisável e testável (e será detalhada em um plano numerado em `plans/` antes da execução, conforme `AGENTS.md`):

### Fase 1 — Infraestrutura Supabase e Camada de Cliente
- **Entregas:** `supabase/schema.sql`, `supabase/seed.sql`, `api/public-config.js`, `assets/js/supabase-client.js`, `assets/js/imoveis-service.js` e atualização de `vercel.json`.
- **Critérios de aceite:**
  - Script SQL executa sem erros no Supabase e ativa RLS em `public.imoveis` e `storage.objects`.
  - Consulta anônima retorna apenas imóveis com `status <> 'oculto'` e bloqueia `INSERT`/`UPDATE`/`DELETE` (erro 401/403).
  - `/api/public-config` responde `200 OK` com URL e `anon` key válidas, sem expor `service_role`.

### Fase 2 — Autenticação, Shell e Roteamento do `/admin`
- **Entregas:** `admin/index.html`, `assets/js/admin/router.js`, `assets/js/admin/auth.js`, `assets/js/admin/views/login.js`, `assets/js/admin/components/toast.js` e `confirm-modal.js`.
- **Critérios de aceite:**
  - Acessar `/admin`, `/admin/novo` ou `/admin/editar/123` deslogado redireciona para `/admin/login`.
  - Login válido persiste após `F5`; login inválido exibe erro em português.
  - Botão *"Sair"* encerra a sessão e bloqueia novamente as rotas protegidas.
  - Recarregar qualquer subrota `/admin/*` na Vercel não gera `404`.

### Fase 3 — CRUD de Imóveis e Upload WebP
- **Entregas:** `assets/js/admin/views/list.js`, `assets/js/admin/views/form.js`, `assets/js/admin/components/image-uploader.js` e `assets/js/image-webp.js`.
- **Critérios de aceite:**
  - Busca por título/código/bairro, filtro por status, toggle rápido de `destaque` e troca rápida de `status` funcionam e persistem após recarregar.
  - Cadastro completo gera `slug` automático, valida campos obrigatórios e rejeita `codigo` duplicado com mensagem clara.
  - Upload múltiplo (desktop e celular) converte fotos para WebP ≤ 1600 px, exibe progresso, permite definir capa (índice `0`), reordenar (`←`/`→` e drag-and-drop) e excluir com remoção real do objeto no bucket `imoveis-fotos`.
  - Excluir um imóvel exige confirmação e remove tanto o registro no Postgres quanto suas fotos no Storage.

### Fase 4 — Integração no Site Público, Migração e QA Final
- **Entregas:** integração de leitura dinâmica em `index.html` (`VITRINE`, `HERO.BUSCA`, `MODAL-IMOVEL`, `DRAWER-CATALOGO`), remoção/isolamento seguro do fallback estático conforme decisão do usuário, atualização de `docs/nomenclatura.md` e `docs/architecture.md`, e execução do checklist de `skills/qa-validacao-web.md`.
- **Critérios de aceite:**
  - Site público carrega imóveis ativos ordenados por `destaque DESC, created_at DESC`, com skeleton no loading, empty state e tela de erro amigável.
  - Criar, editar preço/foto ou ocultar um imóvel no `/admin` reflete imediatamente ao recarregar o site público, sem novo deploy.
  - Contadores em `VITRINE.FILTRO-CIDADES`, busca por código, filtros de tipo/cidade/ordenação, `MODAL-IMOVEL` (com 1 a N fotos) e `DRAWER-CATALOGO` funcionam sem erros no console.
  - Layout validado em **375 px**, **768 px** e **1280 px** (tanto no site público quanto no `/admin`), com efeitos assinatura preservados e zero regressão visual.

---

## 8. Riscos e Decisões em Aberto

Antes de iniciar a implementação, precisamos confirmar as decisões abaixo (cada uma já acompanha uma recomendação padrão alinhada ao repositório):

| # | Ponto / Ambiguidade encontrada | Impacto | Recomendação padrão |
|---|---|---|---|
| **D1** | **Stack do `/admin`: Zero-build (HTML + Vanilla JS ESM) vs. Vite** — O repositório atual não tem bundler nem `package.json` (`AGENTS.md` orienta manter sem build e sem novas dependências sem aprovação). | Define se haverá etapa de build na Vercel e o formato das env vars (`/api/public-config.js` vs. `VITE_*`). | **Manter Zero-build** (`/admin/index.html` + ES Modules + `@supabase/supabase-js` via CDN ESM + `/api/public-config.js`), preservando a simplicidade do projeto e evitando reescrever `index.html`. |
| **D2** | **Campos extras presentes hoje nos cards e no modal** — `VITRINE.CARD.METRICAS` exibe `Área Total` (`totalArea`) além da privativa; `MODAL-IMOVEL.LATERAL` exibe `Condomínio` e `IPTU`; `MODAL-IMOVEL.MOSAICO` exibe legenda por foto. | Se omitidos do banco, esses blocos ficariam vazios no site público. | **Manter `area_total`, `condominio`, `iptu` e `caption` como opcionais** no banco/formulário (ocultando a linha na UI pública quando estiverem vazios). |
| **D3** | **Exibição de imóveis `reservado` e `vendido` no site público** — A regra de RLS libera `status <> 'oculto'`, portanto `reservado` e `vendido` chegam ao site público. | Definir se aparecem normalmente na vitrine com um selo discreto ou se devem ir para o fim da lista / ficar ocultos. | **Exibir na vitrine** com selo discreto em `VITRINE.CARD.RODAPE` (`Reservado` / `Vendido`) mantendo a foto limpa (`VITRINE.CARD.FOTO`), e ordenar `disponivel` antes de `vendido` ou seguir apenas `destaque DESC, created_at DESC`. |
| **D4** | **Campo `banheiros` na vitrine pública** — Foi pedido no schema do banco, mas hoje não é exibido nem em `VITRINE.CARD.METRICAS` nem em `MODAL-IMOVEL.INFO`. | Evita quebrar o alinhamento atual de 5 colunas do `#modalSpecsBar`. | **Salvar no banco e exibir no formulário do `/admin`**, e exibir no `MODAL-IMOVEL.INFO` apenas quando `banheiros > 0` (ou manter oculto no card para não poluir a linha de métricas). |
| **D5** | **Tema visual do `/admin`** — O site público é claro minimalista (`#FFFFFF`/`#F9F9F8`) com acentos `pool` (`#00B4D8`) e áreas `pool-abyss` (`#041B24`) com glassmorphism. | Define o conforto de leitura no formulário longo em celular. | **Híbrido fiel à marca:** Login e barra superior/navegação em `pool-abyss` (`#041B24`) + glassmorphism + acentos `#00B4D8`, com área interna dos formulários em claro minimalista (`#F9F9F8`/`#FFFFFF`). *(Alternativa: 100% dark navy.)* |
| **D6** | **Carga inicial (seed) dos 6 imóveis demonstrativos** — Os 6 registros atuais em `DADOS` são demonstrativos em base64. | Evita publicar imóveis fictícios em produção por engano. | **Usar `seed.sql` apenas para homologação** (ou manter fallback estático até o primeiro cadastro real) e remover os dados demonstrativos antes do lançamento oficial. |
| **D7** | **Paginação na vitrine pública e no `/admin`** — Hoje há 6 imóveis e nenhuma paginação. | Com até ~30–50 imóveis, filtro em memória é instantâneo; acima disso pode pesar. | **Sem paginação no MVP** (limite de segurança de 100 registros por consulta); adicionar botão *"Carregar mais"* quando o catálogo passar de 30 imóveis. |

### Principais riscos técnicos e mitigação
- **Fotos HEIC vindas de iPhone:** navegadores desktop nem sempre decodificam HEIC via `<canvas>`; no iOS Safari o próprio sistema geralmente converte para JPEG ao selecionar da biblioteca, mas exibiremos mensagem clara caso algum arquivo não possa ser convertido no navegador.
- **Falha parcial de rede ao subir muitas fotos:** cada upload é independente com indicador individual e botão *"Tentar novamente"* apenas para as fotos que falharem, sem perder as demais nem o preenchimento do formulário.
- **Divergência entre Storage e banco:** ao excluir uma foto em um imóvel já existente, a atualização do JSONB `imagens` e a remoção no Storage são coordenadas em sequência, e arquivos enviados em `/admin/novo` que não forem salvos são limpos ao cancelar.
