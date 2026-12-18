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

Ordem de leitura da página e âncoras no `index.html` (também em `plans/plan-007-nomenclatura-partes-site.md`).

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

## Detalhamento por área

### `TOPO` — Cabeçalho fixo

| Código | Nome humano | Âncora no código |
|---|---|---|
| `TOPO.LOGO` | Logo oficial (link para o início) | `<a>` com `<img src="assets/img/logo-poa-floripa-imoveis.png">` dentro de `#mainHeader` |
| `TOPO.MENU` | Menu desktop: Página inicial, Imóveis Selecionados, Sobre Nós, Contato | `<nav class="hidden lg:flex">`; link inicial `#navLinkHome` |
| `TOPO.TELEFONE` | Telefone direto Florianópolis/WhatsApp | `<a href="https://wa.me/5548999990240">` com ícone `phone` |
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

Sem subpartes. Formulário com Nome completo, E-mail, Telefone, botão "Cadastrar-se" e `#newsletterFeedback`; JS `submitNewsletter(event)`.

### `RODAPE` — Rodapé

| Código | Nome humano | Âncora no código |
|---|---|---|
| `RODAPE.MARCA` | Logo e frase institucional | primeira coluna (`md:col-span-5`) do `<footer>` |
| `RODAPE.CONTATO` | Telefones Porto Alegre/Florianópolis e e-mail | segunda coluna (`md:col-span-4`) do `<footer>` |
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

Sem subpartes. Cabeçalho "Atendimento Personalizado", formulário com `#visitSubjectInput`, `#visitNameInput`, `#visitPhoneInput`, botão "Enviar Solicitação" e `#visitSuccessFeedback`; JS `openPrivateVisitModal()`, `openPrivateVisitFromModal()`, `closePrivateVisitModal()`, `submitPrivateVisit()`.

### `WHATSAPP` — WhatsApp flutuante

| Código | Nome humano | Âncora no código |
|---|---|---|
| `WHATSAPP.BOTAO` | Botão redondo flutuante com pulso | `<button onclick="toggleWaMenu()" aria-label="Atendimento via WhatsApp">` (`.wa-official-pulse`) |
| `WHATSAPP.MENU` | Painel com contatos de Porto Alegre e Florianópolis | `#waFloatingMenu`; JS `toggleWaMenu()` |

### `DADOS` — Base de imóveis e imagens

Sem `data-part` (bloco JS). Contém:

- `IMG_PONTE_FLORIPA`, `IMG_POA_GASOMETRO`, `IMG_SOBRADO_POA`, `IMG_COB_FLORIPA`, `IMG_APTO_BC`, `IMG_CHALE_GRAMADO`, `IMG_APTO_ITAPEMA`, `IMG_MANSAO_POA` (base64).
- Atribuição das imagens do Hero e do Sobre.
- `const PROPERTIES`: array de imóveis com `id`, `purpose`, `type`, `city`, `state`, `neighborhood`, `title`, `price`, `condo`, `iptu`, `totalArea`, `area`, `bedrooms`, `suites`, `parking`, `createdOrder`, `mainImage`, `gallery`, `description`, `features`.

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
```

Ao criar uma nova seção, modal, componente ou bloco de dados: adicionar o código neste documento, incluir a âncora no código e, para áreas raiz em HTML, adicionar `data-part="codigo-em-minusculas"`.
