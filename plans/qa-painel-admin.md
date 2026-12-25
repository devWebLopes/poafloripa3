# Relatório de QA e Documentação — Painel Administrativo `/admin`

- **Data:** 22/12/2026
- **Agente:** A5 — Agente-QA-Seguranca (T6.1 e T6.3)
- **Escopo auditado:** `index.html`, `admin/index.html`, `assets/js/**`, `vercel.json`, `supabase/schema.sql` (somente leitura) + documentação em `docs/nomenclatura.md` e `docs/architecture.md`.
- **Referências:** [PRD v2](../docs/prd_painel_admin_imoveis_v2.md) (decisões D1–D7 e ajustes AT1–AT5), [prompts dos agentes](../docs/prompts_agentes_painel_admin.md), [nomenclatura](../docs/nomenclatura.md), [arquitetura](../docs/architecture.md).
- **Nota de escopo:** o PRD v2 substitui o PRD v1. Por isso **não** são exigidos `/api/public-config.js` (AT2 adota configuração estática em `/assets/js/supabase-config.js`) nem `supabase/seed.sql` de imagens (D6).

## Veredito

> **`PENDENTE DE CORREÇÕES`**

Motivo principal: **bloqueio P0 da Etapa 1 (A1/T1.3)** — o arquivo `assets/js/supabase-config.js` não existe no repositório. Sem ele o `/admin` não autentica nem acessa o banco em produção (o site público cai no fallback estático). Também há ajustes de UX/acessibilidade no `/admin` (A3) e recomendações de hardening/higiene a corrigir antes do aceite final.

---

## 1. Bloqueios e pendências

### P0 — Bloqueio (impede aprovação)

| ID | Agente | Arquivo / linha | Problema | Ação exata |
|---|---|---|---|---|
| **B1** | **A1** (T1.3) | `assets/js/supabase-config.js` (ausente); `assets/js/supabase-client.js:23,129–133` | O módulo de configuração não existe: em runtime real `/assets/js/supabase-config.js` responde **404** e `getSupabaseConfig()` retorna `error: "Arquivo /assets/js/supabase-config.js não encontrado."`. O `/admin/login` exibe o aviso “O painel ainda não está conectado ao servidor” (`#loginConfigWarning` visível) e todo o fluxo autenticado/CRUD fica indisponível. O site público só usa o fallback `PROPERTIES`. | Criar `assets/js/supabase-config.js` exportando `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `STORAGE_BUCKET = 'imoveis-fotos'` (somente chave pública `anon`/publishable, obtida via Supabase MCP `get_project_url` e `get_publishable_keys`; **nunca `service_role`**). Reexecutar T1.3 e avisar A5 para revalidação. |

### P1 — Pendências externas de validação (A1 / proprietário)

Não são bugs de código, mas impedem comprovar os critérios de aceite da Etapa 1 e o fluxo real de ponta a ponta:

| ID | Agente | Item | Como validar |
|---|---|---|---|
| **V1** | A1 (T1.1/T1.2) | `supabase/schema.sql` existe e declara tabela, índices, trigger, RLS, bucket e policies; porém **não é possível confirmar pelo repositório** que foi aplicado no projeto Supabase, que o bucket `imoveis-fotos` existe com as policies e que `get_advisors` está limpo. | Aplicar via Supabase MCP e anexar saída de `get_advisors` + teste anônimo (`select` só vê `status <> 'oculto'`; `INSERT/UPDATE/DELETE` anônimos retornam 401/403). |
| **V2** | A1/Proprietário | Login real, persistência de sessão após `F5` com banco real, CRUD completo, upload WebP real e exclusão em 2 tempos contra o Storage real não foram exercitados (sem credenciais configuradas). | Após B1, A5 executa a bateria real: login inválido/válido, `F5` em `/admin`, `/admin/novo`, `/admin/editar/:id`; criar/editar/excluir com fotos no desktop e em 375 px; cancelar edição após marcar foto para remoção e confirmar que o arquivo permanece no Storage. |
| **V3** | Proprietário | Passos manuais do Dashboard (desativar cadastro público, criar usuário do proprietário, configurar *Site URL*) não têm evidência no repositório. | Conferir no checklist do PRD v2 (Etapa 0 / T0.2) antes do go-live. |

---

## 2. Ajustes listados para os agentes responsáveis

### A3 — Agente-Admin-UI

| ID | Severidade | Arquivo / linha | Problema | Ação exata |
|---|---|---|---|---|
| **A3-1** | **P2 (obrigatório para aceite)** | `assets/js/admin/components/toast.js:233` e `:248–249`; `assets/js/admin/views/form.js:529` | Alvos de toque abaixo de 44×44 px no mobile (PRD §5.1 “alvos de toque ≥ 44×44 px”; medição em runtime 375 px): botão fechar toast `h-9 w-9` = **36×36 px**; botão de ação opcional do toast `min-h-[36px]` = **36 px**; botão “Remover diferencial” `h-8 w-8` = **32×32 px** (dois botões visíveis no formulário de edição). | Subir os três alvos para no mínimo 44×44 px (ex.: `h-11 w-11`, `min-h-[44px]` com `min-w-[44px]` no botão de remover diferencial; manter o ícone no tamanho atual). Revalidar em 375 px. |
| **A3-2** | P3 (limpeza) | `assets/js/admin/views/form.js:102–117` (chamadas em `:1061` e `:1077`) | `loadErrorTemplate(message)` recebe `message`, mas não a utiliza no template; o texto é preenchido depois via `textContent` (`:1063`, `:1079`). Não há XSS (comportamento está seguro), é apenas código morto/ambíguo. | Remover o parâmetro não usado ou documentar no JSDoc que o preenchimento é feito via `textContent`; sem urgência. |
| **A3-3** | P3 (sugestão) | `assets/js/admin/views/form.js:312–321` | O bloco `ADMIN.FOTOS` usa `#blocoFotos`/`aria-labelledby="blocoFotos"` e `[data-image-uploader]`, sem `data-part` próprio. | Opcional: adicionar `data-part="admin-fotos"` em `#blocoFotos` (ou no container do uploader) para busca direta, alinhado à regra 5 de `docs/nomenclatura.md`. A âncora atual já está documentada. |

### A4 — Agente-Publico-Vitrine

| ID | Severidade | Arquivo / linha | Problema | Ação exata |
|---|---|---|---|---|
| **A4-1** | P3 (hardening) | `index.html:2036` (lightbox); também `:1633`, `:1962`, `:1975` | No lightbox, `img.src = photo.src` recebe a URL do banco sem validação de esquema; nas demais saídas a URL é escapada para HTML (`escapeData`), mas também não há checagem de protocolo. Como o campo é gravado apenas por administrador autenticado, o risco é baixo, porém é o único ponto em que uma string do banco vira `src` sem camada adicional. | Validar URLs de imagem antes de usar em `src` (aceitar apenas `https://`/`http://`, preferencialmente origin do projeto Supabase), ignorando/placeholder para valores inválidos, tanto no `index.html` quanto no `list.js:196,225` e no `image-uploader.js:418`. |
| **A4-2** | P3 (borda) | `index.html:1645–1648` (`VITRINE.CARD.METADADOS`) | A linha de metadados do card (`flex items-center justify-between`) pode gerar rolagem horizontal em 375 px quando bairro/tipo contêm uma string longa sem espaços. No teste adversarial (payload XSS de ~43 caracteres no bairro) o documento mediu `scrollWidth = 409` com viewport `375`. Com os dados normais/fallback e com o mock sem esse campo longo, **não houve overflow** em 375/768/1280. | Adicionar `min-w-0`, `flex-wrap` e `break-words` (ou `truncate` no bloco direito) nos spans de cidade/bairro e código/tipo para robustez a textos longos. |
| **A4-3** | P3 (evidência) | `index.html` (bloco `DADOS` legado) | O bloco base64 `IMG_*`/`PROPERTIES` permanece como fallback (previsto em D6 até a migração). Após cadastrar os imóveis reais no `/admin`, a remoção (T6.2) ainda é necessária para reduzir o HTML de ~1 MB. | Nenhuma ação agora; registrar como pendência da Etapa 6/T6.2 após aprovação dos imóveis reais. |

### A0 / Proprietário (segurança e documentação)

| ID | Severidade | Arquivo / item | Problema | Ação exata |
|---|---|---|---|---|
| **A0-1** | P2 (segurança/higiene) | `supa.txt` (raiz, 1.499 bytes, não versionado); `bkp_antes_admin.zip` (raiz, ~49,8 MB, não versionado); ausência de `.gitignore` | Há arquivo `supa.txt` no diretório do projeto contendo URL do `mcp.supabase.com` e termos relacionados a credenciais/senha, além de um backup zip antigo do site. O repositório não tem `.gitignore`, aumentando o risco de commit acidental. **Não foi encontrado `service_role`, JWT, `sb_secret_` nem chave `sbp_` nesses arquivos**; ainda assim não devem ir para o Git. | Adicionar `.gitignore` com `supa.txt`, `bkp_antes_admin.zip` e artefatos locais de QA; mover/remover esses arquivos conforme decisão explícita do proprietário (não foram apagados pelo A5). |
| **A0-2** | P3 (documentação) | `docs/README.md` | O índice ainda descreve “SPA de arquivo único / sem backend” e não menciona `/admin` nem Supabase. Fora do escopo de escrita permitido ao A5 nesta etapa (`docs/nomenclatura.md` e `docs/architecture.md`). | Atualizar `docs/README.md` (e `agents.md`, se necessário) para refletir painel `/admin` + Supabase e a área `ADMIN`. |

---

## 3. Resultado da auditoria T6.1

### 3.1 Caminhos absolutos em `/admin` — **OK**

- `admin/index.html`: favicons/logo em `/assets/img/...`, navegação em `/admin`, `/admin/novo`, `/` e módulo em `/assets/js/admin/router.js` (`:12–15`, `:359`, `:365`, `:377`, `:381`, `:386`, `:423`, `:440`). O único link não iniciado por `/` é o skip-link `href="#adminMain"` (`:350`), que é fragmento intencional da mesma página.
- `assets/js/admin/**` e `assets/js/imoveis-service.js`: imports estáticos e dinâmicos (inclusive `import('/assets/js/admin/views/login.js')`, `list.js` e `form.js` em `router.js:173–175`) usam caminhos `/assets/...`; nenhum import relativo encontrado.
- Teste de navegação direta com `F5` em `/admin`, `/admin/novo` e `/admin/editar/:id` no harness não gerou 404 de asset/módulo.

### 3.2 Sanitização XSS — **OK** (com recomendação A4-1)

Auditoria estática dos pontos que usam `innerHTML`/interpolação em template:

- `index.html`:
  - `escapeHtmlData()` em `:1373–1383` e `escapeData()` em `:1385–1387`; usado em todos os campos de `renderProperties()` (`:1616–1685`: título, bairro, cidade, tipo, código, áreas/métricas, imagem e `alt`), `getStatusBadgeMarkup()` é estático (`:1586–1594`), `formatCurrencyBRL()` opera sobre número.
  - Modal: título/endereço/preço/condomínio/IPTU/código via `textContent` (`:1929–1939`); mosaico escapa `src`, `alt` e legenda (`:1959–1980`); `specsBar` (`:1998–2003`), descrição (`:2005–2007`) e características (`:2009–2015`) usam `escapeData()`; legenda do lightbox via `textContent` (`:2038`).
  - Drawer: `escapeData()` em código, bairro, título, área e suítes (`:2071–2076`).
  - `onclick` inline usam `escapeJsArg()` sobre ID (`:1636`, `:2069`).
  - Exceção de hardening: `img.src = photo.src` em `:2036` (sem validação de esquema) — ver **A4-1**.
- `/admin`:
  - `list.js` `cardTemplate()` escapa `id`, título, código, cidade, UF, bairro, tipo, status, imagem e preço (`:186–242`); mensagem de erro da listagem é inserida via `textContent` (`:329–330`).
  - `form.js` `formTemplate()` escapa opções de tipo/status/cidade (`:119–126`); erros de carregamento/salvamento via `textContent` (`:1063`, `:1079`); diferenciais via `textContent` (`:526`); `innerHTML` do botão remover diferencial é literal estático (`:533`).
  - `login.js`: template estático; mensagens/avisos via `textContent`; `passwordToggleIcon.innerHTML` (`:377–379`) usa apenas literais estáticos de ícone.
  - `image-uploader.js`: `escapeHtml()` em `id`, legenda, `src`, `alt`, nome e mensagem de erro (`:353–475`); `toast.js` e `confirm-modal.js` constroem tudo com `createElement`/`textContent` (sem `innerHTML`).
  - `router.js`: stubs e tela de erro (`:321`, `:431–437`) são templates estáticos; mensagem preenchida via `textContent`.

**Prova em runtime (harness):** injetados payloads `"<img src=x onerror=...>"`, `"<script>...</script>"`, `"<svg onload=...>"` em título, bairro, descrição, diferenciais e legendas. Resultado em `/admin` (lista e formulário de edição), no modal público e na vitrine: `window.__xss === 0`, `img[src="x"] === 0` (inclusive após clicar no card e abrir o modal). A descrição do modal foi renderizada com entidades escapadas (`&lt;img ...&gt;`). Nenhum script executou.

### 3.3 Ausência de `service_role` — **OK**

- Nenhuma ocorrência executável de `service_role` em `index.html`, `admin/index.html`, `assets/js/**`, `vercel.json` ou `supabase/schema.sql`. A única menção no código é o comentário `assets/js/supabase-client.js:15` (“nunca `service_role`”); há também menções em documentação (`docs/PRD-painel-admin-imoveis.md`, `docs/prd_painel_admin_imoveis_v2.md`, `docs/prompts_agentes_painel_admin.md`), sem valor de chave.
- Varredura por padrões de segredo (`sbp_`, `sb_secret_`, JWT `eyJ...`) no código do app: nenhuma ocorrência. `supabase-client.js` usa apenas a chave pública (`SUPABASE_ANON_KEY`) e o endurecimento real fica na RLS.
- Observação de higiene: `supa.txt` na raiz (fora do Git) contém URL do MCP e termos de credencial — ver **A0-1**.

### 3.4 Exclusão em 2 tempos (`pendingDeletes`) — **OK (estático)** · validação real pendente (V2)

- `form.js:765` captura `const pendingDeletes = uploader ? uploader.getPendingDeletes() : []`; `:772` executa `upsertImovel(payload)`; somente após sucesso (`:780–794`) chama `removeStoragePaths(pendingDeletes)` e, se bem-sucedido, `uploader?.clearPendingDeletes()`. Em erro de banco, a fila não é apagada.
- `image-uploader.js:627–665`: na edição, foto persistida removida entra em `pendingDeletes` (`:656–658`) sem tocar no Storage; no upload novo não persistido (`:659–665`), remove o arquivo da sessão. Há ainda limpeza de uploads não salvos em `cleanupUnsavedUploads()` (`:876`) ao cancelar/sair do cadastro novo.
- Exclusão do imóvel inteiro: `list.js:588–603` confirma com `confirmDestructive()` (código + título) e chama `deleteImovelWithPhotos()` (`imoveis-service.js:1010–1042`), que remove os paths do Storage antes do `DELETE` no Postgres.
- O comportamento real contra o bucket (cancelar edição preservando o arquivo) permanece na bateria V2 após B1.

### 3.5 Upload com `cacheControl: '31536000'` — **OK (estático)**

- `assets/js/admin/components/image-uploader.js:539–543`: `upload(path, blob, { cacheControl: '31536000', contentType, upsert: false })`.
- `assets/js/imoveis-service.js:946–950`: mesmo `cacheControl: '31536000'` na API de serviço.
- Caminhos seguem `buildPhotoPath()` (`imoveis/{imovel_id}/{timestamp}-{nome}.webp`) em `imoveis-service.js:923`; compressão/limite em `image-webp.js`; índice `0` de `imagens` é a capa.

### 3.6 `loading="lazy"` + capa-only na vitrine — **OK (estático + runtime)**

- Capa do card: `index.html:1632–1634` usa apenas `prop.mainImage` (`gallery[0]?.src` no mapeamento `:1421`/`:1460`) com `loading="lazy" decoding="async"`. A galeria completa só é montada em `openPropertyModal()` (`:1959–1980`, imagens também lazy).
- Listagem admin: `list.js:223–230` usa a primeira imagem (`item.imagens?.[0]?.url`) com `loading="lazy" decoding="async"`.
- Uploader: pré-visualizações com `loading="lazy" decoding="async"` (`image-uploader.js:418`).
- Runtime: na vitrine (375 e 1280 px) o card renderizou 1 `<img>` com `loading="lazy" decoding="async"`; ao abrir o modal foram montadas 5 miniaturas (limite do mosaico) com os mesmos atributos; no formulário de edição, 7 cards de foto com `loading="lazy"`.

### 3.7 Responsividade (375 / 768 / 1280 px) — **OK no `/admin`** · observação de borda no site público

Harness local (porta 4173) com mock de config, Auth, PostgREST e Storage; Playwright Chromium; medição de `documentElement.scrollWidth`/`body.scrollWidth` vs. `innerWidth` e altura de alvos de toque.

**`/admin` (autenticado via mock):**

| Rota / estado | 375 px | 768 px | 1280 px |
|---|---|---|---|
| `/admin/login` | sem overflow; sem erros | sem overflow; sem erros | sem overflow; sem erros |
| `/admin` (2 cards mock) | sem overflow; cards ok | sem overflow | sem overflow |
| `/admin` após `F5` | sem overflow; 2 cards | sem overflow; 2 cards | sem overflow; 2 cards |
| `/admin/novo` | sem overflow; uploader presente; botão salvar 169×48 px | sem overflow; botão 129×48 px | sem overflow; botão 129×48 px |
| `/admin/editar/:id` | sem overflow; 7 fotos; campos preenchidos | sem overflow; 7 fotos | sem overflow; 7 fotos |
| `/admin/editar/:id` após `F5` | sem overflow; 7 fotos | sem overflow; 7 fotos | sem overflow; 7 fotos |

- Guard de rota/redirect: `/admin/novo?origem=qa` deslogado → `/admin/login?redirect=%2Fadmin%2Fnovo%3Forigem%3Dqa`; após `F5` permanece no login com `redirect`; após login retorna a `/admin/novo?origem=qa` com formulário montado.
- Sem overflow horizontal de documento em nenhuma rota testada. Os únicos alvos de toque abaixo de 44 px encontrados estão listados em **A3-1** e **A3-3** (toast e remover diferencial).
- Console nas telas `/admin`: 0 erros, 0 `pageerror`, 0 respostas HTTP ≥ 400 no harness. Único warning: `cdn.tailwindcss.com should not be used in production` — inerente ao CDN adotado (D1), não é erro.

**Site público (`index.html`):**

| Cenário | 375 px | 768 px | 1280 px |
|---|---|---|---|
| Fallback estático (`PROPERTIES`, sem config) | sem overflow (6 cards) | sem overflow (6 cards) | sem overflow (6 cards) |
| Mock Supabase (dados controlados + payload XSS em campos com espaços) | sem overflow na base/modal/drawer testados com mock limpo; **overflow de 34 px no teste adversarial com bairro longo sem espaços** (ver A4-2) | sem overflow | sem overflow |
| Modal aberto (`MODAL-IMOVEL`) | mosaico 5 miniaturas lazy + lightbox ok; `__xss = 0` | ok | ok |
| Drawer | aberto pelo botão mobile (existe só em < lg) | aberto | sem entrada no desktop (decisão D-04) |

- O fallback estático usado no teste de 375 px foi servido com `supabase-config.js` interceptado como 404, confirmando que o layout original continua íntegro nos três breakpoints. No cenário de mock com os payloads XSS, o único overflow veio da string longa sem espaços no bairro, não de regressão de layout dos dados normais.

### 3.8 `F5` e autenticação — **OK em harness mock** · fluxo real bloqueado por B1

- Com mock de `supabase-config.js` e `/auth/v1/*`, o login em `/admin/login` autenticou e navegou para `/admin`; `F5` em `/admin`, `/admin/novo` e `/admin/editar/:id` manteve a sessão (persistida em `localStorage` pelo SDK) e renderizou as views novamente.
- Sem mock (repositório como está): `/assets/js/supabase-config.js` → 404; `/admin/login` mostra `#loginConfigWarning` visível; `/admin` e rotas protegidas redirecionam para `/admin/login` com `redirect`, mantendo o comportamento após reload.
- Login real contra o Supabase, sessão após expiração/refresh e logout (botão “Sair”) ficam para a revalidação V2 após B1.

### 3.9 Itens não verificáveis neste ambiente

- Execução real do `supabase/schema.sql` no projeto (T1.1) e `get_advisors` (T1.2) — **V1**.
- RLS real: `anon` só lê `status <> 'oculto'`; `anon` não escreve; `authenticated` faz CRUD completo (T1.2) — **V1/V2**.
- Upload real de imagem (conversão WebP, limite 15 MB, `cacheControl`), exclusão real em 2 tempos e reflexo imediato no site público após salvar — **V2**.
- Lighthouse ≥ 90 / Core Web Vitals — não executado nesta rodada (sem ambiente de produção/config real); recomenda-se rodar após B1 na Vercel Preview.

---

## 4. Método e ambiente de QA

- Harness local **fora do repositório**: `C:\Users\evand\AppData\Local\Temp\opencode\qa-server.mjs` (porta 4173), com:
  - `/assets/js/supabase-config.js` mockado (URL local + chave fictícia);
  - `/auth/v1/token`, `/auth/v1/user` e `/auth/v1/logout` mockados (sessão de teste);
  - `/rest/v1/imoveis` mockado com 2 registros (um com payloads XSS em título, bairro, descrição, diferenciais e legendas; outro sem fotos e `oculto`);
  - `/storage/v1/*` mockado;
  - rewrites SPA para `/admin*` → `admin/index.html`.
- Navegador: Python Playwright + Chromium headless; viewports 375×812, 768×1024 e 1280×900; capturas em `C:\Users\evand\AppData\Local\Temp\opencode\qa-shots` (fora do repositório).
- Teste sem mock: servidor estático simples na mesma porta para comprovar o 404 de `supabase-config.js` e o aviso de configuração no login.
- Nenhum arquivo de código foi alterado pelo A5; o harness e as capturas não foram adicionados ao repositório.

---

## 5. Resultado da documentação T6.3 — **CONCLUÍDO**

- **`docs/nomenclatura.md`** atualizado:
  - Regra de contexto da tabela de áreas raiz menciona a área `ADMIN` (fora do `index.html`, em `admin/index.html` + `assets/js/admin/**`).
  - Nova linha `ADMIN` na tabela de áreas raiz (`data-part="admin"` em `admin/index.html` / `#adminApp`).
  - Nova seção `### ADMIN — Painel administrativo (/admin)` com `ADMIN`, `ADMIN.TOPO`, `ADMIN.LOGIN`, `ADMIN.LISTA`, `ADMIN.FORM`, `ADMIN.FORM.IDENTIFICACAO`, `ADMIN.FORM.LOCALIZACAO`, `ADMIN.FORM.DETALHES`, `ADMIN.FOTOS` e `ADMIN.ERRO`, com âncoras reais nos módulos.
  - Exemplo de busca no código para `data-part="admin*"` adicionado em “Como localizar no código”.
- **`docs/architecture.md`** reescrito refletindo a estrutura real de arquivos (`admin/`, `assets/js/admin/**`, `supabase/schema.sql`, `vercel.json`), o fluxo Supabase (Auth/PostgREST/Storage/RLS), a configuração estática `/assets/js/supabase-config.js`, o fluxo do site público com fallback D6, a exclusão em 2 tempos, o cache de 1 ano e as decisões ratificadas D1–D7/AT1–AT5. O estado atual da config ausente (B1) está registrado como nota na seção de estrutura.

---

## 6. Próximos passos (handoff)

1. **A1:** criar `assets/js/supabase-config.js` com `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `STORAGE_BUCKET = 'imoveis-fotos'` (chaves públicas apenas) — resolve **B1**; anexar evidências de **V1/V3** (schema/RLS/bucket aplicados e advisors).
2. **A3:** corrigir alvos de toque (**A3-1**) em `toast.js` e `form.js`; opcionalmente **A3-2/A3-3**.
3. **A4:** avaliar/aplicar **A4-1** (validação de URL em `src`), **A4-2** (quebra de linha nos metadados do card) e manter **A4-3** (T6.2) para depois dos imóveis reais.
4. **A0/Proprietário:** tratar **A0-1** (`.gitignore`/arquivos sensíveis na raiz) e **A0-2** (`docs/README.md`).
5. **A5 (revalidação):** com B1 resolvido, executar V2 (login real, CRUD, upload WebP, exclusão em 2 tempos, `F5`, 375/768/1280 com dados reais) e emitir novo veredito. Com B1 resolvido, A3-1 corrigido e sem blockers na revalidação, o veredito pode passar a **`APROVADO`**.
