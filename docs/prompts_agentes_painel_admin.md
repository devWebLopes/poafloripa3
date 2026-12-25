# Prompts de Execução Multi-Agente — Painel `/admin` (Poa Floripa Imóveis)

Use cada bloco abaixo em uma **nova sessão/chat da sua IDE** (ou subagente), respeitando a ordem dos gates do `docs/PRD-painel-admin-imoveis.md`.

**Antes de rodar o Prompt 1 (Etapa 0):**
1. Salve o PRD v2.0 em `docs/PRD-painel-admin-imoveis.md`.
2. Conecte o Supabase MCP (`https://mcp.supabase.com/mcp?project_ref=<PROJECT_REF>&features=database,docs,development,debugging`) na IDE e conclua o login OAuth.
3. No Dashboard do Supabase: desative *Allow new users to sign up* e crie a conta do proprietário em *Authentication → Users → Add User* (*Auto Confirm = ON*).

---

## Prompt 1 — `A1` (Agente-Supabase-MCP) — Etapa 1

```markdown
Atue como o agente **A1 — Agente-Supabase-MCP** conforme definido em `docs/PRD-painel-admin-imoveis.md` (Seções 3, 4.1, 6 e Etapa 1: Tasks T1.1, T1.2 e T1.3).

### Escopo permitido (fronteira estrita)
- Arquivos que você PODE criar/editar: apenas `supabase/schema.sql` e `assets/js/supabase-config.js`.
- NÃO altere `index.html`, `vercel.json`, nem crie arquivos de UI ou serviços JS.
- NÃO manipule senhas de usuários e NUNCA exponha `service_role`.

### Tasks a executar
1. **T1.1:** Crie `supabase/schema.sql` exatamente conforme a Seção 4.1 do PRD (tabela `public.imoveis`, índices, trigger `trg_imoveis_updated_at`, RLS de `public.imoveis`, bucket público `imoveis-fotos` com limite 5 MB e MIME WebP/JPEG/PNG, e as 4 policies em `storage.objects`) e aplique no projeto via **Supabase MCP** (`apply_migration`).
2. **T1.2:** Execute auditoria de segurança e performance via MCP (`get_advisors`) e valide que a role `anon` só lê registros com `status <> 'oculto'` e não tem permissão de escrita em `public.imoveis` nem em `storage.objects`.
3. **T1.3:** Obtenha `SUPABASE_URL` e a chave pública `anon` / publishable via MCP (`get_project_url` e `get_publishable_keys`) e crie `assets/js/supabase-config.js` exportando `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `STORAGE_BUCKET = 'imoveis-fotos'`.

### Handoff obrigatório ao concluir
Retorne um resumo curto com:
1. Arquivos criados e status da migration;
2. Resultado do `get_advisors` (confirmando zero alertas críticos de RLS);
3. Confirmação de que `supabase-config.js` contém apenas chaves públicas.
```

---

## Prompt 2 — `A2` (Agente-Core-Servicos) — Etapa 2

```markdown
Atue como o agente **A2 — Agente-Core-Servicos** conforme definido em `docs/PRD-painel-admin-imoveis.md` (Seções 2, 4.2, 6 e Etapa 2: Tasks T2.1 a T2.4).

### Escopo permitido (fronteira estrita)
- Arquivos que você PODE criar/editar:
  - `vercel.json`
  - `assets/js/supabase-client.js`
  - `assets/js/image-webp.js`
  - `assets/js/imoveis-service.js`
- NÃO altere `index.html`, `supabase/schema.sql` nem crie telas do `/admin`.
- Stack **Zero-build (ES Modules nativos no navegador)**, sem `package.json` nem bundler. Use `@supabase/supabase-js` v2 via `esm.sh`.

### Tasks a executar
1. **T2.1 (`vercel.json`):** Adicione os `rewrites` SPA para `/admin` e `/admin/(.*)` apontando para `/admin/index.html`, preservando `version: 2`, `cleanUrls: true` e `trailingSlash: false`.
2. **T2.2 (`assets/js/supabase-client.js`):** Crie o cliente singleton consumindo `/assets/js/supabase-config.js` (caminho absoluto) + helper `isSupabaseConfigured()`.
3. **T2.3 (`assets/js/image-webp.js`):** Implemente redimensionamento proporcional (máximo 1600 px no maior lado, sem ampliar fotos menores), conversão client-side para `image/webp` (qualidade `0.82`) com fallback para `image/jpeg` (`0.85`), rejeição de arquivos > 15 MB com mensagem em pt-BR e sanitização de nome de arquivo (`[a-z0-9-]`, máx. ~40 caracteres).
4. **T2.4 (`assets/js/imoveis-service.js`):** Implemente e documente com JSDoc:
   - `listPublicImoveis()` (aplica ordenação D3: `disponivel` → `reservado` → `vendido`, e dentro de cada grupo `destaque DESC, created_at DESC`, limite 100);
   - `listAdminImoveis()`, `getImovelById(id)`, `upsertImovel(payload)`, `patchImovel(id, patch)`;
   - `uploadImovelPhoto(imovelId, file)` usando `image-webp.js`, path `imoveis/{imovel_id}/{timestamp}-{nome}.webp` e `cacheControl: '31536000'`;
   - `removeStoragePaths(paths)` e `deleteImovelWithPhotos(imovel)`;
   - helper `escapeHtml(str)` e tradução de erros comuns do Postgres/Supabase para pt-BR (incluindo `23505` para código/slug duplicado).

### Handoff obrigatório ao concluir
Liste os arquivos alterados/criados e a assinatura exata (exports + parâmetros + retornos) de cada função exportada para os agentes A3 e A4.
```

---

## Prompt 3 — `A3` (Agente-Admin-UI) — Etapa 3 (Shell, Auth e Roteamento)

```markdown
Atue como o agente **A3 — Agente-Admin-UI** conforme definido em `docs/PRD-painel-admin-imoveis.md` (Seções 2, 4.2, 5 RF01, 6 e Etapa 3: Tasks T3.1 a T3.3).

### Escopo permitido (fronteira estrita)
- Arquivos que você PODE criar/editar:
  - `admin/index.html`
  - `assets/js/admin/auth.js`
  - `assets/js/admin/router.js`
  - `assets/js/admin/views/login.js`
  - `assets/js/admin/components/toast.js`
  - `assets/js/admin/components/confirm-modal.js`
- NÃO edite `index.html` nem os arquivos da camada Core (`assets/js/imoveis-service.js`, etc.).
- **REGRA CRÍTICA (AT1):** Todos os `<script>`, `<link>`, `<img>` e `import` devem usar **caminhos absolutos começando com `/`** (ex.: `/assets/js/...`, `/assets/img/...`) para não quebrar ao dar `F5` em `/admin/editar/:id`.

### Tasks a executar
1. **T3.1 (`admin/index.html`):** Crie a entrada da SPA administrativa com `<meta name="robots" content="noindex, nofollow">`, Tailwind CSS CDN com os tokens oficiais de `docs/design-system.md` (tema híbrido D5: barra superior e login em Dark Navy `#041B24`/`#072A36` + glassmorphism + acento `#00B4D8`; área interna em `#F9F9F8`/`#FFFFFF`), fontes `Cormorant Garamond` e `Plus Jakarta Sans`, e Lucide Icons.
2. **T3.2 (`auth.js`, `router.js`, `toast.js`, `confirm-modal.js`):**
   - `auth.js`: `getSession`, `onAuthStateChange`, `signIn(email, password)`, `signOut`, com erros traduzidos para pt-BR.
   - `router.js`: History API cobrindo `/admin`, `/admin/` (normalizando barra final), `/admin/login`, `/admin/novo` e `/admin/editar/:id`, com guard de autenticação redirecionando deslogados para `/admin/login` e logados em `/admin/login` para `/admin`. (Deixe stubs limpos para as views `list` e `form` que serão implementadas na Etapa 4.)
   - `toast.js`: toasts acessíveis (sucesso/erro/aviso) em pt-BR.
   - `confirm-modal.js`: modal de confirmação destrutiva com fechamento por `Esc` e foco gerenciado.
3. **T3.3 (`views/login.js`):** Tela de login em Dark Navy + glassmorphism com logo `/assets/img/logo-poa-floripa-imoveis.png`, estado de loading no botão *Entrar* e feedback claro de erro.

### Handoff obrigatório ao concluir
Informe os arquivos criados, como o `router.js` registra as views `list` e `form` para a Etapa 4, e confirme que todos os paths são absolutos (`/`).
```

---

## Prompt 4 — `A3` (Agente-Admin-UI) — Etapa 4 (Listagem, Formulário e Uploader WebP)

> **Dica:** Você pode disparar este Prompt 4 e o **Prompt 5 (`A4`)** em paralelo após validar a Etapa 3.

```markdown
Atue como o agente **A3 — Agente-Admin-UI** conforme definido em `docs/PRD-painel-admin-imoveis.md` (Seções 2, 5 RF02–RF04, 6 e Etapa 4: Tasks T4.1 a T4.3).

### Escopo permitido (fronteira estrita)
- Arquivos que você PODE criar/editar:
  - `assets/js/admin/views/list.js`
  - `assets/js/admin/views/form.js`
  - `assets/js/admin/components/image-uploader.js`
  - `assets/js/admin/router.js` (apenas para conectar as views `list` e `form` no lugar dos stubs)
- NÃO edite `index.html` nem a camada Core. Mantenha todos os caminhos absolutos (`/`).

### Tasks a executar
1. **T4.1 (`views/list.js`):** Listagem mobile-first consumindo `listAdminImoveis()`:
   - Cabeçalho com `+ Novo imóvel`, link `Ver site público ↗` e `Sair`;
   - Busca instantânea por título, código ou bairro (sem acento/case-insensitive), filtro por status (com contadores) e cidade;
   - Card/linha com miniatura da capa, código, título, cidade/bairro, tipo, preço em BRL, toggle otimista de `destaque` (com rollback em erro), seletor rápido de `status` (`disponivel`, `reservado`, `vendido`, `oculto`), botão *Editar* e *Excluir* (via `confirm-modal.js` exibindo código + título e chamando `deleteImovelWithPhotos`).
2. **T4.2 (`components/image-uploader.js`):**
   - Drag-and-drop no desktop + botão grande acessível no mobile (`multiple`, `accept="image/jpeg,image/png,image/webp,image/heic"`);
   - Barra de progresso individual por foto (*Comprimindo…* → *Enviando…* → *Concluído* / *Erro + Tentar novamente*);
   - Badge **Capa** no índice `0`, botão *Definir como capa* nas demais, reordenação por botões `←` / `→` (obrigatório para mobile) e drag-and-drop, campo opcional de legenda por foto;
   - **REGRA CRÍTICA DE EXCLUSÃO SEGURA (AT3):** na edição de um imóvel existente, remover uma foto apenas tira da lista visual e adiciona o `path` em uma fila `pendingDeletes` (NÃO apaga do Storage na hora). Em cadastro novo (`/admin/novo`), rastrear `sessionUploadedPaths` para limpar do Storage caso o usuário cancele sem salvar.
3. **T4.3 (`views/form.js`):** Formulário `/admin/novo` e `/admin/editar/:id` em 4 blocos (Identificação, Localização e medidas, Detalhes, Fotos):
   - Gerar `crypto.randomUUID()` para novos imóveis antes do upload;
   - `finalidade` travada em *Venda*; `tipo` com exatamente as 8 opções oficiais; `cidade` preenchendo `uf` (`RS`/`SC`) automaticamente; máscara BRL em `preço`; `slug` automático editável com trava após edição manual; diferenciais via tags (Enter, botão `+ Adicionar` ou colar múltiplas linhas);
   - Aviso `beforeunload` para alterações não salvas e barra fixa de ações no rodapé no mobile;
   - **Salvamento coordenado:** primeiro chama `upsertImovel()` no Postgres; **somente se der sucesso**, chama `removeStoragePaths(pendingDeletes)` e limpa a fila. Exibir erro claro em pt-BR para código duplicado (`23505`).

### Handoff obrigatório ao concluir
Confirme os arquivos criados/atualizados e valide o fluxo completo: criar → subir múltiplas fotos → reordenar capa → remover foto e cancelar (foto preservada) → remover foto e salvar (removida do Postgres e do Storage).
```

---

## Prompt 5 — `A4` (Agente-Publico-Vitrine) — Etapa 5 (Site Público)

> **Dica:** Pode rodar em paralelo com o Prompt 4 (`A3`), pois edita apenas `index.html`.

```markdown
Atue como o agente **A4 — Agente-Publico-Vitrine** conforme definido em `docs/PRD-painel-admin-imoveis.md` (Seções 2, 5 RF05, 6 e Etapa 5: Tasks T5.1 a T5.3).

### Escopo permitido (fronteira estrita)
- Único arquivo que você PODE editar: `index.html`.
- NÃO altere `/admin/**`, `assets/js/**` nem `vercel.json`.
- **NÃO remova ainda** o bloco legado `PROPERTIES` / `IMG_*` (ele fica como fallback de segurança até a homologação na Task T6.2).
- Preserve 100% do layout atual, design tokens (`ESTILO`) e efeitos assinatura (`ESTILO.EFEITOS`).

### Tasks a executar
1. **T5.1 (Leitura dinâmica e estados):**
   - Importe `listPublicImoveis`, `isSupabaseConfigured` e `escapeHtml` de `/assets/js/imoveis-service.js` e `/assets/js/supabase-client.js`;
   - Exiba 3 cards skeleton (`animate-pulse` na mesma proporção do `.sarda-card`) em `#propertiesGrid` durante o carregamento;
   - Se `isSupabaseConfigured()` for verdadeiro, use exclusivamente a resposta do Supabase (exibindo `VITRINE.VAZIO` se retornar 0 registros, ou card de erro amigável com botão *Tentar novamente* em falha de rede); se não estiver configurado, mantenha o fallback para `PROPERTIES`.
2. **T5.2 (Sincronização e segurança XSS):**
   - Recalcule dinamicamente os contadores de `VITRINE.FILTRO-CIDADES` (`Todos (N)`, `Porto Alegre (N)`, `Florianópolis (N)`);
   - Atualize a contagem de fotos em `VITRINE.CARD.RODAPE` (`Ver detalhes e N fotos →` ou `Ver detalhes →`);
   - Exiba selo discreto em `VITRINE.CARD.RODAPE` quando `status` for `reservado` ou `vendido`, mantendo a foto (`VITRINE.CARD.FOTO`) limpa;
   - Conecte `HERO.BUSCA.COMPLETA`, `HERO.BUSCA.CODIGO` e `DRAWER-CATALOGO` à lista dinâmica;
   - Aplique `escapeHtml()` (ou `textContent`) em todo dado vindo do banco (`titulo`, `bairro`, `descricao`, `diferenciais`, `caption`, `condominio`, `iptu`).
3. **T5.3 (Performance e Mosaico 1..N):**
   - Na vitrine, carregue apenas a capa (`imagens[0]`) com `loading="lazy"` e `decoding="async"`; a galeria completa só carrega ao abrir `MODAL-IMOVEL`;
   - Adapte `.auxiliadora-mosaic` (`MODAL-IMOVEL.MOSAICO`) para funcionar bem com 1, 2, 3, 4, 5 ou mais fotos (exibindo overlay `+N fotos` na 5ª célula quando houver mais de 5, e navegação Anterior/Próxima por todas as fotos no `MODAL-IMOVEL.LIGHTBOX`);
   - Oculte `condominio`, `iptu` e `area_total` quando vazios e exiba `banheiros` em `MODAL-IMOVEL.INFO` somente quando `banheiros > 0` (D2 e D4).

### Handoff obrigatório ao concluir
Resuma exatamente quais blocos de `index.html` foram alterados e confirme que nenhum efeito visual ou filtro existente sofreu regressão.
```

---

## Prompt 6 — `A5` (Agente-QA-Seguranca) — Etapa 6 (QA e Documentação)

```markdown
Atue como o agente **A5 — Agente-QA-Seguranca** conforme definido em `docs/PRD-painel-admin-imoveis.md` (Seção 6 e Etapa 6: Tasks T6.1 e T6.3).

### Escopo permitido (fronteira estrita)
- Arquivos que você PODE criar/editar: `docs/nomenclatura.md`, `docs/architecture.md` e relatório de QA em `plans/qa-painel-admin.md`.
- **Somente leitura** nos arquivos de código (`index.html`, `admin/index.html`, `assets/js/**`, `vercel.json`). Se encontrar bugs, liste-os de forma objetiva com arquivo, linha e agente responsável (A2, A3 ou A4) sem editar código diretamente.

### Tasks a executar
1. **T6.1 (Auditoria técnica e QA):**
   - Verifique se todos os imports/assets em `admin/index.html` e `assets/js/admin/**` usam caminhos absolutos (`/`);
   - Audite sanitização contra XSS (`escapeHtml`/`textContent`) em `index.html` e nas views do `/admin`;
   - Verifique se `service_role` não aparece em nenhum arquivo do repositório;
   - Confira a lógica de exclusão em 2 tempos (`pendingDeletes` no `form.js` / `image-uploader.js`), `cacheControl: '31536000'` no upload e `loading="lazy"` + capa-only na vitrine;
   - Valide responsividade em **375 px**, **768 px** e **1280 px**, além do `F5` em `/admin`, `/admin/login`, `/admin/novo` e `/admin/editar/:id`.
2. **T6.3 (Documentação):**
   - Atualize `docs/nomenclatura.md` registrando `ADMIN`, `ADMIN.LOGIN`, `ADMIN.LISTA`, `ADMIN.FORM` e `ADMIN.FOTOS`;
   - Atualize `docs/architecture.md` refletindo a nova estrutura de arquivos e fluxo Supabase.

### Handoff obrigatório ao concluir
Entregue o veredito do QA (`APROVADO` ou `PENDENTE DE CORREÇÕES`) com a lista exata de ajustes, se houver.
```

---

## Prompt Bônus — `A4` (Limpeza pós-go-live) — Task T6.2

> **Dispare somente depois** de cadastrar os imóveis reais pelo `/admin` e validar que o site público já está exibindo todos eles corretamente.

```markdown
Atue como o agente **A4 — Agente-Publico-Vitrine** executando apenas a Task **T6.2** de `docs/PRD-painel-admin-imoveis.md`.

### Escopo permitido
- Único arquivo: `index.html`.

### Tarefa
Remova o bloco legado de imagens base64 (`IMG_*`) e os 6 imóveis demonstrativos estáticos (`PROPERTIES`) de `index.html`, mantendo o carregamento 100% dinâmico via Supabase com skeleton, empty state (`VITRINE.VAZIO`) e tela de erro amigável com botão *Tentar novamente*.

### Critério de aceite
Informe o tamanho final de `index.html` antes e depois (meta: cair de ~1 MB para < 100 KB) e confirme que não restaram referências quebradas às constantes removidas.
```
