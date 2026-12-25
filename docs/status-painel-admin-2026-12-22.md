# Status de Implementação — Painel Administrativo `/admin` (PRD v2)

- **Projeto:** Poa Floripa Imóveis
- **Documento base auditado:** [prd_painel_admin_imoveis_v2.md](prd_painel_admin_imoveis_v2.md) (v2.0, 20/12/2026)
- **Data desta análise:** 22/12/2026
- **Fontes cruzadas:** repositório local (`admin/`, `assets/js/`, `supabase/`, `vercel.json`), [plans/qa-painel-admin.md](../plans/qa-painel-admin.md) (QA de 22/12/2026) e consulta **em tempo real** ao projeto Supabase conectado via MCP (`list_tables`, `list_migrations`, `list_extensions`, `get_issues`, `select * from storage.buckets`).
- **Nomenclatura utilizada:** códigos oficiais de [nomenclatura.md](nomenclatura.md)

---

## 1. Qual é o "último PRD"

| PRD | Escopo | Status |
|---|---|---|
| `prds/levantamento-alteracoes-site-2026-11-13.md` → `docs/prd-alteracoes-site-2026-11-13.md` | Marca, azul, filtros, textos, seção `DUAS-CAPITAIS` | ✅ Concluído no código; auditado em [status-levantamento-alteracoes-2026-12-17.md](status-levantamento-alteracoes-2026-12-17.md). Resta apenas governança (telefone definitivo, CRECI/CNPJ, deploy). |
| **`docs/prd_painel_admin_imoveis_v2.md`** (20/12/2026) | Painel `/admin` + Supabase (autenticação, CRUD de imóveis, upload de fotos, integração com a vitrine) | 🟡 **PRD vigente, ainda em execução.** É o objeto desta análise. |

O PRD v2 organiza o trabalho em **6 agentes especializados** (`A0` a `A5`) e **7 etapas** (Etapa 0 a Etapa 6).

---

## 2. Panorama por etapa

| Etapa | Entrega | Código no repositório | Estado real (verificado nesta análise) |
|---|---|---|---|
| **0** — Setup MCP + conta do proprietário | Config do MCP na IDE, usuário admin no Supabase Auth, signup público desativado | — | ⚠️ Sem evidência no repositório de que o usuário administrador foi criado ou que o signup foi desativado |
| **1** — Provisionamento Supabase (`A1`) | `supabase/schema.sql` aplicado: tabela `imoveis`, índices, trigger, RLS, bucket `imoveis-fotos` e policies | ✅ `supabase/schema.sql` existe | 🔴 **Nunca foi aplicado no projeto Supabase conectado.** `list_tables` (schema `public`) retornou vazio, `list_migrations` retornou vazio e `select * from storage.buckets` retornou vazio. `assets/js/supabase-config.js` (`SUPABASE_URL`/`SUPABASE_ANON_KEY`) também **não existe** no repositório |
| **2** — Core services (`A2`) | `supabase-client.js`, `imoveis-service.js`, `image-webp.js`, rewrites em `vercel.json` | ✅ todos presentes | — |
| **3** — Shell/Auth do `/admin` (`A3`) | `admin/index.html`, `router.js`, `auth.js`, `login.js` | ✅ presentes | — |
| **4** — CRUD + Uploader (`A3`) | `list.js`, `form.js`, `image-uploader.js`, `toast.js`, `confirm-modal.js` | ✅ presentes | — |
| **5** — Integração na vitrine pública (`A4`) | Leitura dinâmica em `index.html` (`VITRINE`, `HERO.BUSCA`, `MODAL-IMOVEL`, `DRAWER-CATALOGO`) | ✅ código presente (`index.html` aparece como `modified`) | — |
| **6** — QA final, limpeza do base64, docs | Relatório de QA + remoção do bloco legado `PROPERTIES`/base64 | 🟡 QA executado em 22/12/2026 (`plans/qa-painel-admin.md`) | Veredito: **PENDENTE DE CORREÇÕES** |

**Conclusão objetiva:** todo o código das Etapas 2 a 5 já foi escrito. Mas a Etapa 1 — a própria infraestrutura de dados no Supabase — **não existe de fato**. Isso é mais grave do que o próprio relatório de QA registrou: ele apontava apenas que "não é possível confirmar pelo repositório" se o schema foi aplicado (item V1 do QA); a consulta direta ao projeto real, feita nesta análise, confirma que **não foi aplicado** (zero tabelas, zero migrations, zero buckets). Hoje, se o `/admin` for aberto em produção, ele não autentica nem grava nada — o site público só continua funcionando porque ainda cai no fallback estático (`PROPERTIES`/base64).

---

## 3. O que falta, em ordem de bloqueio

### 🔴 Bloqueador real (impede qualquer uso do painel)

1. **Aplicar `supabase/schema.sql` no projeto Supabase** via MCP (`apply_migration`) — tabela `imoveis`, índices, trigger `updated_at`, RLS e bucket `imoveis-fotos` com policies.
2. **Criar `assets/js/supabase-config.js`** com `SUPABASE_URL`, `SUPABASE_ANON_KEY` (chave pública/anon) e `STORAGE_BUCKET = 'imoveis-fotos'` — corresponde ao bloqueio **B1** do QA de 22/12/2026.
3. **Etapa 0 manual no Dashboard:** desativar *Allow new users to sign up* e criar o usuário único do proprietário (*Auto Confirm*).

### 🟡 Correções já listadas no QA de 22/12/2026 (`plans/qa-painel-admin.md`)

4. **A3 (UI do `/admin`):** 3 alvos de toque abaixo de 44×44 px no mobile — botão fechar toast (`toast.js`, 36×36 px), ação opcional do toast (36 px) e botão "Remover diferencial" no formulário (`form.js`, 32×32 px). Obrigatório para o aceite (**A3-1**).
5. **A4 (vitrine pública, `index.html`):** validar esquema de URL antes de usar em `img.src` no lightbox (hardening XSS leve, **A4-1**); risco de overflow horizontal em 375 px em `VITRINE.CARD.METADADOS` quando bairro/tipo tiverem string longa sem espaços (**A4-2**).
6. **Governança/higiene:** não há `.gitignore`; `supa.txt` (menciona credenciais do MCP) e `bkp_antes_admin.zip` (~50 MB) estão soltos na raiz, não versionados — resolver antes de qualquer commit/push (**A0-1**).
7. **Documentação:** `docs/README.md` ainda descreve o site como "sem backend", sem mencionar `/admin` nem Supabase (**A0-2**).

### 🟢 Pendências de negócio (não são bugs de código)

8. Validar no banco real, depois do item 1: RLS anônimo só lê `status <> 'oculto'`; CRUD completo autenticado; upload WebP real; exclusão em 2 tempos (`pendingDeletes`) — itens **V1/V2** do QA.
9. Depois de cadastrar os imóveis reais pelo `/admin`: remover o bloco legado `IMG_*`/`PROPERTIES` (base64) de `index.html`, reduzindo o HTML de ~1 MB para poucos KB (**T6.2**).
10. Travar o MCP com `&read_only=true` (ou desativá-lo) após o go-live (**T6.4**).
11. Itens herdados do PRD de alterações do site, ainda em aberto: telefones definitivos (hoje placeholder `99999-...`), CRECI sem número / CNPJ / endereço no rodapé (`RODAPE.BARRA-FINAL`), contraste do texto branco sobre a barra azul (abaixo de WCAG AA, por pedido do cliente).
12. Nada foi commitado/deployado ainda — `git status` mostra `admin/`, `assets/js/`, `supabase/` e os PRDs/QA como *untracked*, e `index.html`/`vercel.json`/`docs/architecture.md`/`docs/nomenclatura.md` como modificados.

---

## 4. Sugestão de próximos passos (ordem recomendada)

1. **Fechar o bloqueio real primeiro:** aplicar `supabase/schema.sql` no projeto via MCP (`A1`), rodar `get_advisors`, obter as chaves públicas (`get_project_url`/`get_publishable_keys`) e gerar `assets/js/supabase-config.js`. Sem isso, nenhum teste de ponta a ponta é válido.
2. Completar a Etapa 0 manual no Dashboard (desativar signup público, criar usuário do proprietário).
3. Corrigir os 3 alvos de toque (**A3-1**) e os 2 itens de hardening da vitrine (**A4-1**/**A4-2**) — já estão bem especificados no relatório de QA.
4. Rodar a bateria real (**V1/V2** do QA): login de verdade, CRUD completo, upload de foto, exclusão em 2 tempos, `F5` nas rotas protegidas, tudo em 375/768/1280 px.
5. Resolver a higiene de repositório: criar `.gitignore`, decidir o destino de `supa.txt` e `bkp_antes_admin.zip` (não devem ir para o Git).
6. Atualizar `docs/README.md` (**A0-2**) para refletir `/admin` + Supabase.
7. Só então: cadastrar os imóveis reais pelo painel, remover o bloco base64 de `index.html` (**T6.2**), travar o MCP em modo leitura e — com aprovação explícita do proprietário — commitar e avaliar o deploy em produção.
