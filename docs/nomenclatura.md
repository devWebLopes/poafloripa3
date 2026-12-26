# Nomenclatura das partes do site

Mapa oficial para nomear cada parte do site em solicitações, planos, documentação e código. Todo agente deve usar estes códigos para localizar e descrever alterações.

## Regras

1. Códigos em **PT-BR, MAIÚSCULAS, sem acentos**, com hífen quando necessário; o nome humano aparece com acentos.
2. Hierarquia `ÁREA.SUBPARTE` (e `ÁREA.SUBPARTE.ITEM` quando útil). O prefixo é sempre uma área raiz da tabela de áreas.
3. Código único: não reutilizar nomes; ao criar uma parte nova, registrá-la aqui.
4. Toda solicitação, plano, PRD e documentação deve citar o código da parte (ex.: `DUAS-CAPITAIS.CONTROLES`).
5. Áreas raiz do `index.html` têm o atributo `data-part` em minúsculas (ex.: `data-part="duas-capitais"`) para busca direta no código.
6. A coluna "Âncora no código" é a fonte para localizar a parte: id, seletor, função JS ou constante.

## Como solicitar uma alteração

- "Em `VITRINE.CARD.RODAPE`, trocar o texto 'Ver detalhes e 5 fotos' por 'Ver detalhes'."
- "Ajustar `DUAS-CAPITAIS.CONTROLES`: aumentar o tempo de troca das fotos."
- "No `MODAL-IMOVEL.LATERAL`, mudar a ordem dos botões."

## Áreas raiz

Ordem de leitura da página e âncoras no `index.html` (também em `plans/plan-007-nomenclatura-partes-site.md`). A área `ADMIN` é a única fora do `index.html`: fica em `admin/index.html` e nos módulos `assets/js/admin/**`.

| Código | Nome humano | `data-part` | Âncora no código |
|---|---|---|---|
| `TOPO` | Cabeçalho fixo (barra azul piscina) | `topo` | `<header id="mainHeader">` |
| `HERO` | Banner principal + busca | `hero` | primeira `<section>` (logo após o header) |
| `VITRINE` | Seção "Imóveis Selecionados" | `vitrine` | `<main id="imoveisSelecionados">` |
| `CONSULTORIA` | Faixa "Quer encontrar seu próximo imóvel..." | `consultoria` | `<section>` entre `main` e `#quemSomos` |
| `SOBRE` | Seção "Sobre Nós" | `sobre` | `<section id="quemSomos">` |
| `DUAS-CAPITAIS` | Seção "De Porto Alegre a Florianópolis" | `duas-capitais` | `<section id="duasCapitais">` |
| `NEWSLETTER` | Seção "Receba novidades" | `newsletter` | `<section id="contatoSection">` |
| `RODAPE` | Rodapé | `rodape` | `<footer>` |
| `MODAL-IMOVEL` | Modal de detalhes do imóvel | `modal-imovel` | `<div id="propertyModal">` |
| `DRAWER-CATALOGO` | Drawer "Explorar Imóveis de Luxo" | `drawer-catalogo` | `<div id="catalogDrawer">` |
| `MODAL-ATENDIMENTO` | Modal "Solicitar Contato" | `modal-atendimento` | `<div id="visitModal">` |
| `WHATSAPP` | WhatsApp flutuante | `whatsapp` | wrapper fixo `bottom-6 right-6 z-40` |
| `DADOS` | Base de imóveis e imagens | — | `const IMG_*`, `const PROPERTIES` (JS) |
| `ESTILO` | Tokens, CSS customizado e efeitos | — | `tailwind.config` e `<style>` no `<head>` |
| `ADMIN` | Painel administrativo SPA (`/admin`) | `admin` | `admin/index.html`: `<div id="adminApp" data-part="admin">` e `<script type="module" src="/assets/js/admin/router.js">` |

## Detalhamento por área

### `TOPO` — Cabeçalho fixo

| Código | Nome humano | Âncora no código |
|---|---|---|
| `TOPO.LOGO` | Logo oficial (link para o início) | `<a>` com `<img src="assets/img/logo-poa-floripa-imoveis.png">` dentro de `#mainHeader` |
| `TOPO.MENU` | Menu desktop: Página inicial, Imóveis Selecionados, Sobre Nós, Contato | `<nav class="hidden lg:flex">`; link inicial `#navLinkHome` |
| `TOPO.TELEFONE` | Telefone direto Florianópolis/WhatsApp | `<a href="https://wa.me/5548991191004">` com ícone `phone` |
| `TOPO.MENU-MOBILE` | Botão "Menu" (abre o drawer) | `<button onclick="openCatalogDrawer()">` (classe `lg:hidden`) |

### `HERO` — Banner principal + busca

| Código | Nome humano | Âncora no código |
|---|---|---|
| `HERO.FOTOS` | Slideshow Ponte Hercílio Luz ↔ Orla do Guaíba, pílula de cidades e autoplay | `#heroSlide0`, `#heroSlide1`, `#heroImgFloripa`, `#heroImgPoa`, `#backdropBtn0`, `#backdropBtn1`; JS `setHeroBackdrop()` e `setInterval` de 11 s |
| `HERO.TEXTOS` | Título principal (`h1`) e subtítulo | `h1` e `<p>` dentro de `div.text-center` |
| `HERO.BUSCA` | Caixa de busca flutuante | `div.relative.z-20 > div.lag-item[data-lag="0.02"]` |
| `HERO.BUSCA.ABAS` | Abas "Busca completa" / "Por código" e "Limpar filtros" | `#tabBuscaCompleta`, `#tabBuscaCodigo`, botão `resetAllFilters()`; JS `switchSearchTab()` |
| `HERO.BUSCA.COMPLETA` | Quatro caixinhas + botão Buscar | `form#formBuscaCompleta`: `#filterPurpose`, `#filterType`, `#filterLocation`, `#filterSort`; JS `applySearchFilters()` |
| `HERO.BUSCA.CODIGO` | Busca por código do imóvel | `form#formBuscaCodigo`: `#codeSearchInput`; JS `searchByCode()` |

### `VITRINE` — Imóveis Selecionados

| Código | Nome humano | Âncora no código |
|---|---|---|
| `VITRINE.CABECALHO` | Título "Imóveis Selecionados" e subtítulo | `#collectionHeading` + `<p>` irmão |
| `VITRINE.FILTRO-CIDADES` | Atalhos Todos / Porto Alegre / Florianópolis | `#cityQuickTodos`, `#cityQuickPoa`, `#cityQuickFloripa`; JS `filterByCityQuick()`, `updateQuickCityButtons()` |
| `VITRINE.GRADE` | Grade de cards renderizada via JS | `#propertiesGrid`; JS `renderProperties(list)` |
| `VITRINE.CARD` | Card de imóvel (template JS) | `<article class="sarda-card ...">` dentro de `renderProperties()`; clique abre `openPropertyModal(id)` |
| `VITRINE.CARD.FOTO` | Foto principal do card | `<img class="... sarda-card-img">` no template de `renderProperties()` |
| `VITRINE.CARD.METADADOS` | Cidade • bairro e código • tipo | primeira `div` de texto do card em `renderProperties()` |
| `VITRINE.CARD.METRICAS` | Linha de áreas, dorms, suítes e vagas | div com `totalArea`, `area`, `bedrooms`, `suites`, `parking` em `renderProperties()` |
| `VITRINE.CARD.PRECO` | Valor de venda em destaque | `formatCurrencyBRL(prop.price)` em `renderProperties()` |
| `VITRINE.CARD.TITULO` | Título descritivo do imóvel | `<h3>` do card em `renderProperties()` |
| `VITRINE.CARD.RODAPE` | Rodapé do card ("Venda Exclusiva" / "Ver detalhes e 5 fotos") | última `div` do `<article>` em `renderProperties()` |
| `VITRINE.VAZIO` | Estado vazio "Nenhum imóvel encontrado com estes filtros." | bloco de `if (list.length === 0)` em `renderProperties()` |

### `CONSULTORIA` — Faixa de consultoria personalizada

Sem subpartes. Contém título, texto e botão "Falar com Especialista" (`onclick="openPrivateVisitModal(...)"`).

### `SOBRE` — Sobre Nós

| Código | Nome humano | Âncora no código |
|---|---|---|
| `SOBRE.FOTO` | Fotografia principal com lag scroll | `#editorialImgMain` (recebe `IMG_COB_FLORIPA`) |
| `SOBRE.CARD-FLUTUANTE` | Card flutuante com foto secundária e legenda | `div.architectural-float-delayed` com `#editorialImgSecondary` |
| `SOBRE.TEXTO` | Sobrancelha "Negócios Imobiliários", título "Sobre Nós" e parágrafo | `div.lg:col-span-6.lg:pl-6.lag-item` dentro de `#quemSomos` |

### `DUAS-CAPITAIS` — De Porto Alegre a Florianópolis

| Código | Nome humano | Âncora no código |
|---|---|---|
| `DUAS-CAPITAIS.FUNDO` | Quatro fotos de fundo em crossfade com Ken Burns e véu | `.dc-photo-band`, `.dc-slide[data-dc-slide]`, `.dc-veil`; CSS `#duasCapitais`, `.dc-*`; JS `initDuasCapitais()` |
| `DUAS-CAPITAIS.CABECALHO` | Pílula Porto Alegre ↔ Florianópolis, sobrancelha e título | `[data-dc-city-btn]`, `#duasCapitaisTitle` |
| `DUAS-CAPITAIS.INTRO` | Moldura de introdução com blur | `.dc-float-wrap > .dc-glass-card > p.dc-intro` |
| `DUAS-CAPITAIS.COLUNAS` | Duas molduras: "Capital Gaúcha — 1772" e "Ilha da Magia — SC" | `.dc-columns` com dois `.dc-glass-card` |
| `DUAS-CAPITAIS.FECHAMENTO` | Moldura de fechamento com destaque lateral azul piscina | `.dc-glass-card.dc-glass-card--accent.dc-closing` |
| `DUAS-CAPITAIS.CONTROLES` | Quatro indicadores, legenda ativa e botão pausar/reproduzir | `.dc-controls`: `[data-dc-dot]`, `#dcActiveSlideLabel`, `[data-dc-toggle]`; JS `initDuasCapitais()`, `SLIDE_DURATION`, `SLIDE_LABELS` |

### `NEWSLETTER` — Receba novidades

| Código | Nome humano | Âncora no código |
|---|---|---|
| `NEWSLETTER.FORM` | Formulário Nome/E-mail/Telefone + botão "Cadastrar-se" + consentimento LGPD | `<form onsubmit="submitNewsletter(event)">`: `#newsletterNameInput`, `#newsletterEmailInput`, `#newsletterPhoneInput`, `#newsletterConsentInput`, `#newsletterSubmitBtn` |
| `NEWSLETTER.AVISO` | Mensagens de sucesso/erro | `#newsletterFeedback` (sucesso) e `#newsletterError` (erro) |

JS `submitNewsletter(event)` (async) grava um lead em `public.leads` via `assets/js/leads-service.js` (`createLead`). Honeypot `#newsletterHpInput`.

### `RODAPE` — Rodapé

| Código | Nome humano | Âncora no código |
|---|---|---|
| `RODAPE.MARCA` | Logo de rodapé (`logo-poa-floripa-imoveis-rodape.png`) e frase institucional | primeira coluna (`md:col-span-5`) do `<footer>` |
| `RODAPE.CONTATO` | Telefone Florianópolis, e-mail, endereço e CRECI | segunda coluna (`md:col-span-4`) do `<footer>` |
| `RODAPE.VEJA-TAMBEM` | Links "Cadastre seu imóvel", "Encomende seu imóvel", "Fale conosco" | terceira coluna (`md:col-span-3`), botões com `openPrivateVisitModal(...)` |
| `RODAPE.BARRA-FINAL` | Linha final com CRECI e cidades | última `div` do `<footer>` |

### `MODAL-IMOVEL` — Modal de detalhes do imóvel

| Código | Nome humano | Âncora no código |
|---|---|---|
| `MODAL-IMOVEL.TOPO` | Barra fixa com código, cidade/bairro e botão Fechar | topo sticky de `#propertyModal`: `#modalRefCode`, `#modalCityBadge`, botão `closePropertyModal()` |
| `MODAL-IMOVEL.MOSAICO` | Mosaico de 5 fotos clicáveis | `#modalPhotoMosaic` (`.auxiliadora-mosaic`), gerado em `openPropertyModal()`; clique chama `showActivePhoto(idx)` |
| `MODAL-IMOVEL.LIGHTBOX` | Foto ampliada com legenda e botão fechar | `#activePhotoViewer`: `#activePhotoCaption`, `#activePhotoImg`; JS `showActivePhoto()`, `hideActivePhotoViewer()` |
| `MODAL-IMOVEL.INFO` | Título, endereço e barra de 5 métricas | `#modalTitle`, `#modalAddress`, `#modalSpecsBar` |
| `MODAL-IMOVEL.DESCRICAO` | Bloco "Descrição do Imóvel" | título + `#modalDescription` |
| `MODAL-IMOVEL.CARACTERISTICAS` | Bloco "Características e Infraestrutura" | título + `#modalFeatures` |
| `MODAL-IMOVEL.LATERAL` | Coluna lateral: valor, condomínio, IPTU, código e botões | `div.lg:col-span-4` com `#modalPrice`, `#modalCondo`, `#modalIptu`, `#modalCodeSide`, `#modalWhatsappBtn`, botão `openPrivateVisitFromModal()` |

### `DRAWER-CATALOGO` — Explorar Imóveis de Luxo

| Código | Nome humano | Âncora no código |
|---|---|---|
| `DRAWER-CATALOGO.LISTA-POA` | Lista de imóveis de Porto Alegre + "Ver em Porto Alegre" | `#drawerListPoa` e botão `filterByCityQuick('Porto Alegre')` |
| `DRAWER-CATALOGO.LISTA-FLORIPA` | Lista de imóveis de Florianópolis + "Ver em Florianópolis" | `#drawerListFloripa` e botão `filterByCityQuick('Florianópolis')` |
| `DRAWER-CATALOGO.RODAPE` | Linha "Venda Exclusiva • POA & Floripa" + "Limpar filtros" | última `div` de `#catalogDrawer` |

Itens das listas são gerados por `populateCatalogDrawer()`; abertura/fechamento por `openCatalogDrawer()` / `closeCatalogDrawer()`.

### `MODAL-ATENDIMENTO` — Solicitar Contato

| Código | Nome humano | Âncora no código |
|---|---|---|
| `MODAL-ATENDIMENTO.FORM` | Formulário Assunto/Nome/Telefone + botão "Enviar Solicitação" | `<form onsubmit="submitPrivateVisit(event)">`: `#visitSubjectInput`, `#visitNameInput`, `#visitPhoneInput`, `#visitSubmitBtn` |
| `MODAL-ATENDIMENTO.ORIGEM` | Fonte do lead (consultoria, modal de imóvel, rodapé) | `<input type="hidden" id="visitOrigemInput">` preenchido por `openPrivateVisitModal(subjectText, origem)` |
| `MODAL-ATENDIMENTO.AVISO` | Mensagens de sucesso/erro | `#visitSuccessFeedback` e `#visitErrorFeedback` |

JS `openPrivateVisitModal(subjectText, origem)`, `openPrivateVisitFromModal()` (assume origem `imovel-modal`), `closePrivateVisitModal()`, `submitPrivateVisit(event)` (async, grava lead). Honeypot `#visitHpInput`.

### `WHATSAPP` — WhatsApp flutuante

| Código | Nome humano | Âncora no código |
|---|---|---|
| `WHATSAPP.BOTAO` | Botão redondo flutuante com pulso | `<button onclick="toggleWaMenu()" aria-label="Atendimento via WhatsApp">` (`.wa-official-pulse`) |
| `WHATSAPP.MENU` | Painel com contato de Florianópolis | `#waFloatingMenu`; JS `toggleWaMenu()` |

### `DADOS` — Base de imóveis e imagens

Sem `data-part` (bloco JS). Contém:

- `IMG_PONTE_FLORIPA`, `IMG_POA_GASOMETRO`, `IMG_SOBRADO_POA`, `IMG_COB_FLORIPA`, `IMG_APTO_BC`, `IMG_CHALE_GRAMADO`, `IMG_APTO_ITAPEMA`, `IMG_MANSAO_POA` (base64).
- Atribuição das imagens do Hero e do Sobre.
- `const PROPERTIES`: array de imóveis com `id`, `purpose`, `type`, `city`, `state`, `neighborhood`, `title`, `price`, `condo`, `iptu`, `totalArea`, `area`, `bedrooms`, `suites`, `parking`, `createdOrder`, `mainImage`, `gallery`, `description`, `features`.

### `ADMIN` — Painel administrativo (`/admin`)

SPA zero-build em `admin/index.html` servida também em `/admin/login`, `/admin/novo` e `/admin/editar/:id` pelos rewrites de `vercel.json`. O roteador é `assets/js/admin/router.js` (History API, guard de sessão do Supabase Auth); o shell usa `data-part="admin"` em `#adminApp` e `data-part="admin-topo"` na barra superior.

| Código | Nome humano | Âncora no código |
|---|---|---|
| `ADMIN` | Shell da SPA e roteamento (`/admin`, `/admin/`, `/admin/login`, `/admin/novo`, `/admin/editar/:id`) | `admin/index.html`: `#adminApp[data-part="admin"]`, `#adminMain`, `#adminView`, `#adminToasts`, `#adminConfirmRoot`, `<script type="module" src="/assets/js/admin/router.js">`; `router.js`: `ROUTES`, `navigate()`, `sanitizeRedirect()` |
| `ADMIN.TOPO` | Barra superior autenticada (logo, links Imóveis/Novo, link do site, botão Sair) | `admin/index.html`: `<header id="adminTopbar" data-part="admin-topo" hidden>`, `[data-nav="list"]`, `[data-nav="form"]`, `#adminLogoutBtn` |
| `ADMIN.LOGIN` | Tela de login (Dark Navy + glassmorphism, e-mail/senha, toggle de senha, aviso de configuração) | `assets/js/admin/views/login.js`: `data-part="admin-login"` (~linha 69), `#loginForm`, `#loginEmail`, `#loginPassword`, `#loginPasswordToggle`, `#loginSubmit`, `#loginConfigWarning`, `#loginAlert` |
| `ADMIN.LISTA` | Listagem administrativa (`/admin`): busca, filtros de status/cidade, contadores, cards, toggle de destaque, troca de status, editar e excluir | `assets/js/admin/views/list.js`: `data-part="admin-lista"` (~linha 86), `#adminListSearch`, `#adminCityFilter`, `[data-list-region]`, `[data-status-filter]`, `cardTemplate()`, `listAdminImoveis()`, `confirmDestructive()`, `deleteImovelWithPhotos()` |
| `ADMIN.FORM` | Formulário de cadastro/edição em 4 blocos (`/admin/novo` e `/admin/editar/:id`) | `assets/js/admin/views/form.js`: `data-part="admin-form"` (loading ~linha 90, erro ~linha 104, formulário ~linha 136), `formTemplate()`, `mountForm()`, `[data-action="cancel"]` (barra de ações fixa no mobile), `#saveImovelBtn`, `upsertImovel()`, `removeStoragePaths()` |
| `ADMIN.FORM.IDENTIFICACAO` | Bloco 1 — Identificação (finalidade venda, código, título, slug, tipo) | `form.js`: `<section aria-labelledby="blocoIdentificacao">` |
| `ADMIN.FORM.LOCALIZACAO` | Bloco 2 — Localização e medidas (cidade/UF automática, bairro, preço, áreas, dorms, suítes, banheiros, vagas) | `form.js`: `<section aria-labelledby="blocoLocalizacao">` |
| `ADMIN.FORM.DETALHES` | Bloco 3 — Detalhes (descrição, diferenciais em tags, status, destaque) | `form.js`: `<section aria-labelledby="blocoDetalhes">` |
| `ADMIN.FOTOS` | Bloco 4 — Fotos/uploader: seleção múltipla/drag-and-drop, compressão WebP, progresso, capa (índice `0`), reordenação, legenda e exclusão em 2 tempos (`pendingDeletes`) | `form.js`: `<section aria-labelledby="blocoFotos">`, `#blocoFotos`, `[data-form-photo-count]`, `createImageUploader()`; `assets/js/admin/components/image-uploader.js`: `[data-image-uploader]`, `[data-dropzone]`, `[data-file-input]`, `[data-gallery]`, `[data-photo-card]`, `pendingDeletes`, `getPendingDeletes()`, `clearPendingDeletes()`, `markSaved()` |
| `ADMIN.LEADS` | Listagem de leads (`/admin/leads`): busca, filtros de tipo/status, cards de contato, troca de status, observações e exclusão | `assets/js/admin/views/leads.js`: `data-part="admin-leads"` (~linha 30), `#adminLeadsSearch`, `[data-tipo-filter]`, `[data-status-filter]`, `cardTemplate()`, `listLeads()`; `assets/js/leads-service.js`: `listLeads`, `patchLeadStatus`, `patchLeadObservacoes`, `deleteLead`; rota `leads` em `router.js` (`ROUTES`, `VIEW_LOADERS`) e link `data-nav="leads"` na `admin/index.html` |
| `ADMIN.ERRO` | Tela de erro genérica do roteador/view | `assets/js/admin/router.js`: `data-part="admin-erro"` (~linha 432) |

Componentes compartilhados pelo `ADMIN` (sem `data-part`, âncoras por módulo): `assets/js/admin/auth.js` (sessão/login), `assets/js/admin/components/toast.js` (`#adminToasts`), `assets/js/admin/components/confirm-modal.js` (`#adminConfirmRoot`), `assets/js/admin/components/image-uploader.js` e `assets/js/imoveis-service.js` (CRUD Supabase).

### `ESTILO` — Tokens, CSS customizado e efeitos

Sem `data-part` (aplica-se ao documento). Subpartes:

| Código | Nome humano | Âncora no código |
|---|---|---|
| `ESTILO.CORES` | Paleta `pool`, `brand`, `minimal` e variáveis `:root` | `tailwind.config.theme.extend.colors` e `:root` no `<style>` |
| `ESTILO.TIPOGRAFIA` | Fontes Cormorant Garamond (serif) e Plus Jakarta Sans (sans) | `tailwind.config.theme.extend.fontFamily`, link Google Fonts e `body` |
| `ESTILO.EFEITOS` | Ken Burns, flutuação, lag scroll, hover de cards, mosaico, WhatsApp e header | classes CSS no `<style>` (`.motion-canvas`, `.dc-*`, `.architectural-float*`, `.lag-item`, `.sarda-card*`, `.auxiliadora-mosaic*`, `.wa-official-pulse`, `.header-pool-minimal`) |

## Como localizar no código

```bash
# Área raiz (HTML)
grep -n 'data-part="duas-capitais"' index.html

# Subparte por id/seletor/função citada na tabela
grep -n 'dc-controls\|initDuasCapitais' index.html

# Painel administrativo (admin/index.html + assets/js/admin)
grep -rn 'data-part="admin' admin/index.html assets/js/admin
```

Ao criar uma nova seção, modal, componente ou bloco de dados: adicionar o código neste documento, incluir a âncora no código e, para áreas raiz em HTML, adicionar `data-part="codigo-em-minusculas"`.
