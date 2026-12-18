# Status de Implementação — Levantamento de Alterações (13/11/2026)

- **Projeto:** Poa Floripa Imóveis
- **Documento base auditado:** [levantamento-alteracoes-site-2026-11-13.md](levantamento-alteracoes-site-2026-11-13.md)
- **Data desta auditoria:** 17/12/2026
- **Base verificada no código:** `index.html` (1.825 linhas), `assets/img/`, `docs/design-system.md`, `docs/nomenclatura.md`, `docs/prd-alteracoes-site-2026-11-13.md`, `docs/prd-secao-duas-capitais.md`, `plans/plan-003` a `plans/plan-008` e `tasks.md`
- **Nomenclatura utilizada:** códigos oficiais de [nomenclatura.md](nomenclatura.md)

---

## 1. Resumo Executivo

Todos os **9 itens solicitados** (`ALT-01` a `ALT-09`) no levantamento de 13/11/2026 foram **implementados ou tratados no código local** (`index.html` e `assets/img/`).

Em relação à última revisão do PRD principal (`prd-alteracoes-site-2026-11-13.md` v0.3, de 20/11/2026), o maior avanço posterior foi a conclusão visual de **`ALT-08`** (`DUAS-CAPITAIS`), que deixou de ter a galeria bloqueada e passou a contar com **4 fotografias licenciadas em WebP** em fundo alternado com crossfade, Ken Burns, molduras glassmorphism e clareamento ajustado (Planos 004 a 008).

| Métrica | Quantidade | Itens |
|---|---:|---|
| **Concluído integralmente no código** | 6 | `ALT-01`, `ALT-02`, `ALT-04`, `ALT-05`, `ALT-06`, `ALT-07` |
| **Concluído com exceção / ressalva documentada** | 1 | `ALT-03` (exceção de contraste WCAG AA na barra superior) |
| **Concluído com formato adaptado/evoluído** | 1 | `ALT-08` (fundo fotográfico alternado com 4 fotos: 2 POA + 2 Floripa, em vez de galeria separada com 6–7 fotos) |
| **Auditado e mantido conforme pedido (aguarda decisão futura)** | 1 | `ALT-09` (telefones preservados; definição comercial pendente) |
| **Deploy em produção** | Não executado | Alterações seguem em ambiente local/repositório até aprovação explícita |

---

## 2. Quadro Geral por Requisito (`ALT-01` a `ALT-09`)

| Código | Resumo do pedido | Parte(s) do site (`nomenclatura.md`) | Status atual | Observação principal |
|---|---|---|---|---|
| **ALT-01** | Nova logomarca com “IMÓVEIS” centralizado | `TOPO.LOGO`, `RODAPE.MARCA` | ✅ **Feito** | PNG transparente oficial (`assets/img/logo-poa-floripa-imoveis.png`, 720×148) aplicado no header e rodapé. |
| **ALT-02** | Remover “Explorar Imóveis de Luxo” da barra azul | `TOPO.MENU`, `TOPO.MENU-MOBILE`, `DRAWER-CATALOGO` | ✅ **Feito** | Removido de `TOPO.MENU` (desktop). Título interno de `DRAWER-CATALOGO` mantido de propósito (acessível pelo mobile). |
| **ALT-03** | Clarear azul para “azul piscina” | `ESTILO.CORES`, `TOPO` | ⚠️ **Feito com ressalva** | Token `pool.bar` (`#12B8D8`) aplicado apenas em `TOPO`. Texto branco mantido a pedido do cliente (contraste 2,29:1–3,20:1, abaixo de AA). |
| **ALT-04** | Acrescentar 4 categorias ao filtro “Todas as categorias” | `HERO.BUSCA.COMPLETA`, `VITRINE.VAZIO`, `DADOS` | ✅ **Feito** | `Casas`, `Terrenos`, `Sala comercial` e `Lojas` adicionados ao `#filterType` (9 opções totais). Ainda sem imóveis cadastrados nessas 4 categorias (exibe estado vazio funcional). |
| **ALT-05** | Alterar chamada de contato (RS/SC) e remover CTA “Explorar Acervo Completo” | `CONSULTORIA` | ✅ **Feito** | Título atualizado para “Rio Grande do Sul ou Santa Catarina?” e mantido apenas o CTA “Falar com Especialista”. |
| **ALT-06** | Atualizar título e subtítulo do Hero (“Médio e Alto Padrão” + “Curadoria imobiliária”) | `HERO.TEXTOS` + `<head>` (SEO) | ✅ **Feito** | Textos exatos aplicados no `<h1>` e subtítulo; `<title>` e `<meta name="description">` também atualizados por consistência. |
| **ALT-07** | Substituir “Quem é Poa Floripa” por “Sobre Nós”, novo texto e remover 3 tópicos | `SOBRE.TEXTO`, `TOPO.MENU` | ✅ **Feito** | Título “Sobre Nós”, texto integral aplicado, bloco `<ul>` de 3 tópicos removido e item do menu atualizado para “Sobre Nós”. |
| **ALT-08** | Criar seção final sobre Porto Alegre e Florianópolis (texto + fotos) | `DUAS-CAPITAIS` (`.FUNDO`, `.CABECALHO`, `.INTRO`, `.COLUNAS`, `.FECHAMENTO`, `.CONTROLES`) | ✅ **Feito (formato evoluído)** | Seção `#duasCapitais` criada antes da `NEWSLETTER`, com texto literal integral em molduras glassmorphism e fundo fotográfico alternado com 4 fotos WebP licenciadas (2 POA + 2 Floripa). |
| **ALT-09** | Manter temporariamente o telefone atual | `TOPO.TELEFONE`, `RODAPE.CONTATO`, `WHATSAPP.MENU`, `MODAL-IMOVEL.LATERAL` | ✅ **Mantido** | Telefones originais preservados sem alteração e com paridade verificada entre exibição e `wa.me`. Aguarda futuro número definitivo (chip). |

---

## 3. Detalhamento e Evidências no Código

### `ALT-01` — Atualizar a logomarca
- **Status:** ✅ Concluído
- **Partes afetadas:** `TOPO.LOGO`, `RODAPE.MARCA`
- **O que foi feito:**
  - Aplicada a imagem oficial `assets/img/logo-poa-floripa-imoveis.png` (720×148 px, PNG com transparência, ~43 KB) com “POA + casinha vermelha + FLORIPA” e “IMÓVEIS” branco centralizado abaixo.
  - Inserida com `alt="Poa Floripa Imóveis"` em `TOPO.LOGO` (`index.html` L347–349, `h-[55px] sm:h-[65px]`) e em `RODAPE.MARCA` (`index.html` L804, `h-12`).
  - Link da marca no cabeçalho continua executando `resetAllFilters()`.
  - Como melhoria extra derivada da marca, foram criados e vinculados no `<head>` (`index.html` L10–13) os favicons da casinha (`favicon.ico`, `favicon.svg`, `favicon-96x96.png`, `apple-touch-icon.png`).
- **Observação:** o ativo vigente é PNG de alta nitidez; caso seja necessário uso vetorial/SVG no futuro, permanece opcional.

### `ALT-02` — Remover “Explorar Imóveis de Luxo” da barra azul
- **Status:** ✅ Concluído
- **Partes afetadas:** `TOPO.MENU`, `TOPO.MENU-MOBILE`, `DRAWER-CATALOGO`
- **O que foi feito:**
  - Item “Explorar Imóveis de Luxo” removido da barra de navegação desktop (`TOPO.MENU`, `index.html` L352–365), que agora contém 4 links alinhados: *Página inicial*, *Imóveis Selecionados*, *Sobre Nós* e *Contato*.
  - Conforme o limite da solicitação no levantamento, o `DRAWER-CATALOGO` (`#catalogDrawer`, `index.html` L948–991) **não** foi excluído e permanece acessível no mobile via botão “Menu” (`TOPO.MENU-MOBILE`, `index.html` L373).
- **Observação:** o cabeçalho interno do drawer (`index.html` L955) ainda exibe o título `Explorar Imóveis de Luxo`, o que foi mantido intencionalmente por não ser item da barra azul.

### `ALT-03` — Clarear a cor azul para um “azul piscina”
- **Status:** ⚠️ Concluído com ressalva de acessibilidade
- **Partes afetadas:** `ESTILO.CORES`, `TOPO`
- **O que foi feito:**
  - Criado o token dedicado `pool.bar: '#12B8D8'` no `tailwind.config` (`index.html` L37) e as variáveis CSS `--pool-bar-start: #14BBDC`, `--pool-bar: #12B8D8` e `--pool-bar-end: #0E9CC4` (`index.html` L65–67).
  - Aplicado exclusivamente à barra superior `.header-pool-minimal` (`index.html` L80–91), preservando `#00B4D8` (`pool.DEFAULT`) e `#007791` (`pool.secondary`) nos demais elementos (CTAs, links, rodapé), conforme decisão D-02.
- **Ressalva / Dívida técnica:**
  - Por solicitação do cliente, o texto da barra permaneceu **branco** (`text-white`, `index.html` L343), resultando em contraste entre **2,29:1 e 3,20:1** — abaixo do mínimo WCAG AA (4,5:1 para texto normal). A exceção está registrada em `docs/design-system.md`.
  - Nota menor de higiene de código: os comentários em `index.html` L79 e L341 ainda mencionam “com texto petróleo para contraste AA”, embora o código já use `text-white`.

### `ALT-04` — Acrescentar categorias de imóveis ao filtro
- **Status:** ✅ Concluído
- **Partes afetadas:** `HERO.BUSCA.COMPLETA`, `VITRINE.VAZIO`, `DADOS`
- **O que foi feito:**
  - Preservadas as opções originais (`Todas as categorias`, `Sobrados`, `Coberturas`, `Apartamentos`, `Casas em Condomínio`) e adicionadas as 4 solicitadas em `#filterType` (`index.html` L469–479):
    1. `Casas` (`value="Casa"`)
    2. `Terrenos` (`value="Terreno"`)
    3. `Sala comercial` (`value="Sala Comercial"`)
    4. `Lojas` (`value="Loja"`)
  - Filtragem integrada em `applySearchFilters()` (`index.html` L1438–1463) junto com localização e ordenação.
  - Estado vazio (`VITRINE.VAZIO`) exibe mensagem apropriada e botão “Limpar filtros” quando não há imóveis na categoria.
- **Observação de dados (`DADOS`):** os 6 imóveis atuais em `PROPERTIES` (`index.html` L1096–1291) pertencem apenas às categorias `Sobrado` (2), `Cobertura` (1), `Condomínio` (1) e `Apartamento` (2). Ainda não existem imóveis cadastrados nas 4 novas categorias (respeitando a regra de não inventar dados).

### `ALT-05` — Alterar a chamada de contato e remover CTA
- **Status:** ✅ Concluído
- **Partes afetadas:** `CONSULTORIA`
- **O que foi feito:**
  - Título atualizado exatamente para: *“Quer encontrar seu próximo imóvel no Rio Grande do Sul ou Santa Catarina?”* (`index.html` L578–580).
  - CTA *“Explorar Acervo Completo”* removido da seção; mantido apenas o botão centralizado *“Falar com Especialista”* (`index.html` L584–588), que abre o `MODAL-ATENDIMENTO`.
  - Linha de apoio mantida intacta.

### `ALT-06` — Atualizar título e subtítulo da abertura
- **Status:** ✅ Concluído
- **Partes afetadas:** `HERO.TEXTOS` e metadados de SEO no `<head>`
- **O que foi feito:**
  - `<h1>` atualizado exatamente para: *“Imóveis de Médio e Alto Padrão em Porto Alegre e Florianópolis”* (`index.html` L417–419).
  - Subtítulo atualizado exatamente para: *“Curadoria imobiliária para quem busca sofisticação, localização privilegiada e qualidade de vida”* (`index.html` L421–423), substituindo “Curadoria exclusiva”.
  - `<title>` (`index.html` L6) e `<meta name="description">` (`index.html` L7) atualizados em coerência com a nova redação.
- **Observação menor:** a mensagem de sucesso oculta da `NEWSLETTER` (`#newsletterFeedback`, `index.html` L790) ainda usa a expressão *“nossa curadoria exclusiva”* (fora do escopo do Hero, não solicitada para alteração).

### `ALT-07` — Substituir “Quem é Poa Floripa” por “Sobre Nós”
- **Status:** ✅ Concluído
- **Partes afetadas:** `SOBRE.TEXTO`, `TOPO.MENU`
- **O que foi feito:**
  - Título da seção `#quemSomos` alterado para **“Sobre Nós”** (`index.html` L621–623).
  - Corpo substituído integralmente pelo texto enviado por Tiago (`index.html` L624–626).
  - Bloco `<ul>` com os 3 tópicos antigos removido integralmente.
  - Item correspondente no menu superior (`TOPO.MENU`, `index.html` L359–361) renomeado para **“Sobre Nós”**, mantendo a âncora `#quemSomos`.

### `ALT-08` — Criar seção final sobre Porto Alegre e Florianópolis
- **Status:** ✅ Concluído (com evolução de formato aprovada em `prd-secao-duas-capitais.md` e Planos 004–008)
- **Partes afetadas:** `DUAS-CAPITAIS` (`DUAS-CAPITAIS.FUNDO`, `DUAS-CAPITAIS.CABECALHO`, `DUAS-CAPITAIS.INTRO`, `DUAS-CAPITAIS.COLUNAS`, `DUAS-CAPITAIS.FECHAMENTO`, `DUAS-CAPITAIS.CONTROLES`)
- **O que foi feito:**
  - Seção `#duasCapitais` (`index.html` L638–753) inserida após `SOBRE` e antes de `NEWSLETTER` / `RODAPE`.
  - Título e os **4 parágrafos integrais** fornecidos por Tiago preservados literalmente, organizados em **4 molduras glassmorphism** (introdução, 2 colunas POA/Floripa no desktop, fechamento com destaque lateral `pool`), com texto sempre visível.
  - **Imagens e mídia:** em vez das 4 imagens originais com problemas (duas tinham marca do Google Lens) e em vez de uma galeria estática separada, a solução evoluiu para um **fundo fotográfico alternado** com 4 imagens otimizadas em WebP (`assets/img/duas-capitais-*.webp`), sem marcas de ferramenta e com licença comercial confirmada em 21/11/2026 (`D-DC-01`):
    1. `duas-capitais-poa-noturna.webp` (Porto Alegre)
    2. `duas-capitais-floripa-praia.webp` (Florianópolis)
    3. `duas-capitais-poa-gasometro.webp` (Porto Alegre)
    4. `duas-capitais-floripa-ponte.webp` (Florianópolis)
  - Inclui crossfade suave, efeito Ken Burns, pílula seletora de cidade, indicadores manuais, legenda ativa, botão pausar/reproduzir (`initDuasCapitais()`, `index.html` L1522–1634) e ajuste de clareamento do véu/brilho (`Plan-008`, 17/12/2026).
- **Diferenças em relação à ideia inicial do áudio (`WA0054`):**
  - Quantidade de fotos: o áudio imaginava ~3–4 de POA e ~3 de Floripa (mínimo de 2 de Floripa). A implementação final usa **4 fotos no total (2 de POA + 2 de Floripa)** — atendendo ao mínimo de Florianópolis e mantendo equilíbrio 2×2.
  - As 3 imagens casuais da seção 6.2 do levantamento (`WA0057`, `WA0059`, `WA0061`) foram corretamente descartadas.

### `ALT-09` — Manter temporariamente o telefone atual
- **Status:** ✅ Mantido conforme solicitado
- **Partes afetadas:** `TOPO.TELEFONE`, `RODAPE.CONTATO`, `WHATSAPP.MENU`, `MODAL-IMOVEL.LATERAL`
- **O que foi feito:**
  - Nenhum telefone foi substituído.
  - Paridade verificada entre número exibido e link `wa.me`:
    - `TOPO.TELEFONE` (`index.html` L369–372): `(48) 99999-0240` → `wa.me/5548999990240`
    - `RODAPE.CONTATO` (`index.html` L813–814): `(51) 99999-0149` e `(48) 99999-0240`
    - `WHATSAPP.MENU` (`index.html` L1048–1059): POA `(51) 99999-0149` e Floripa `(48) 99999-0240` com links correspondentes
    - `MODAL-IMOVEL.LATERAL` (`index.html` L1699–1701): seleciona `5551999990149` para POA e `5548999990240` para Floripa.
- **Pendência futura:** os dois números ainda têm formato placeholder (`99999-…`) e aguardam a compra/envio do número definitivo por Tiago.

---

## 4. Situação das 13 Questões Abertas do Levantamento (Seção 7)

| # | Questão aberta no levantamento original | Status atual | Resolução / Pendência |
|---:|---|---|---|
| 1 | Arquivo final da marca | ✅ Resolvido | `assets/img/logo-poa-floripa-imoveis.png` aprovado e aplicado (`TOPO.LOGO`, `RODAPE.MARCA`). |
| 2 | Escopo da nova cor | ✅ Resolvido | Aplicada apenas à barra superior (`TOPO`), conforme D-02. |
| 3 | Código final da cor | ⚠️ Resolvido com exceção | `#12B8D8` (`pool.bar`) com texto branco; exceção de contraste AA registrada. |
| 4 | Menu responsivo (“Explorar Imóveis de Luxo”) | ✅ Resolvido | Removido de `TOPO.MENU`; botão “Menu” mobile segue abrindo `DRAWER-CATALOGO`. |
| 5 | Acesso ao catálogo/drawer | ✅ Resolvido | Mantido no mobile; remoção das entradas no desktop aceita em D-04. |
| 6 | Taxonomia das 4 novas categorias | ✅ Resolvido no frontend | Valores internos definidos no `<select>` e em `skills/catalogo-imoveis.md`; sem backend/CMS ainda. |
| 7 | Renomear “Curadoria” para “Sobre Nós” no menu | ✅ Resolvido | Renomeado para “Sobre Nós” em `TOPO.MENU`. |
| 8 | Formato da seção histórica (aberto vs clique) | ✅ Resolvido | Texto sempre visível em molduras glassmorphism (`DUAS-CAPITAIS`). |
| 9 | Quantidade e imagens finais da galeria | ✅ Resolvido | 4 imagens WebP (2 POA + 2 Floripa) em fundo fotográfico alternado (`DUAS-CAPITAIS.FUNDO`). |
| 10 | Direitos de imagem | ✅ Resolvido | Licença comercial dos 4 ativos confirmada pelo cliente em 21/11/2026 (`D-DC-01`). |
| 11 | Validação factual e jurídica dos textos | 🟡 Parcial / Divergente nos PRDs | `prd-secao-duas-capitais.md` registra `D-DC-03` como confirmado em 21/11/2026; porém `prd-alteracoes-site-2026-11-13.md` ainda lista `D-11` (inclui `SOBRE.TEXTO` — “assessoria jurídica de confiança”) como aberto. Recomenda-se formalizar o aceite único. |
| 12 | Confirmação do telefone vigente | ⏳ Pendente de negócio | Números atuais mantidos; aguarda envio do número definitivo após aquisição do chip. |
| 13 | Consistência geográfica (não expandir RS/SC fora do pedido) | ✅ Resolvido | Alteração RS/SC aplicada apenas em `CONSULTORIA` (e no texto literal de `SOBRE.TEXTO`). |

---

## 5. Pendências Remanescentes e Pontos de Atenção (Pré-Deploy)

Embora o escopo técnico de `ALT-01` a `ALT-09` esteja concluído no código local, permanecem os seguintes itens de encerramento/governança antes de publicação definitiva em produção:

1. **Atualizar documentação desatualizada:** `docs/prd-alteracoes-site-2026-11-13.md` (v0.3) e `tasks.md` (v1.4) ainda marcam `ALT-08` (`RF-08`) como “galeria bloqueada”, pois não foram atualizados após os Planos 004–008.
2. **Duplicidade do levantamento (D-14):** o arquivo `levantamento-alteracoes-site-2026-11-13.md` continua duplicado e idêntico em `docs/` e `prds/`.
3. **Validação formal de `D-11` para `SOBRE.TEXTO`:** confirmar se o aceite de 21/11/2026 (`D-DC-03`) cobre também as alegações de `SOBRE.TEXTO` (“assessoria jurídica de confiança”, “segurança patrimonial”).
4. **Telefones definitivos (`ALT-09` / `D-12`):** substituir `(51) 99999-0149` e `(48) 99999-0240` quando Tiago enviar os números definitivos.
5. **Conformidade institucional fora do escopo original (mas crítica para produção):** `RODAPE.BARRA-FINAL` (`index.html` L831) ainda exibe `CRECI RS/SC` sem número e sem CNPJ/razão social/endereço (achados C-01 e C-02 do PRD).
6. **Acessibilidade de contraste em `TOPO`:** decidir se mantém a exceção de texto branco sobre `#12B8D8` ou se escurece a barra para atingir WCAG AA.
7. **Limpeza de arquivos e comentários:**
   - Existem arquivos legados/originais pesados em `assets/img/` (ex.: `img-poa-01.jpg` com ~15,8 MB e versões `logo-poa-floripa-imoveis-old*.png`, além das imagens com marca do Google Lens `img-poa-054.jpg` e `img-floripa-02.jpg`) que não são carregados pelo `index.html`, mas ficam no repositório.
   - Comentários em `index.html` L79 e L341 ainda citam “texto petróleo para contraste AA” na barra superior.
8. **Deploy em produção:** há alterações locais pendentes de commit e nenhum deploy em produção foi realizado (aguarda aprovação explícita conforme regra 8 de `agents.md`).
