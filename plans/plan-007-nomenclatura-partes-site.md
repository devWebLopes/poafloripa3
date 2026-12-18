# Plano 007 — Nomenclatura das partes do site

- **Status:** Implementado e validado em 16/12/2026 (local; sem deploy)
- **Agente líder:** Arquiteto ([agents/arquiteto.md](../agents/arquiteto.md))
- **Apoio:** Frontend, Conteúdo & Dados, QA & Deploy
- **Escopo:** definir nomes estáveis para cada parte visível e cada bloco de dados/lógica do site, mapeando-os para âncoras do `index.html`. Após aprovação, incorporar à documentação e ao fluxo dos agentes.

## Objetivo

Permitir que o usuário solicite mudanças usando um código curto (ex.: `VITRINE.CARD.RODAPE`) e que qualquer agente localize sem ambiguidade o trecho correspondente no código e na documentação.

## Regras da nomenclatura

1. Códigos em **PT-BR, maiúsculas, sem acentos e com hífen** quando necessário; nome humano com acentos ao lado.
2. Hierarquia `ÁREA.SUBPARTE` (e `ÁREA.SUBPARTE.ITEM` quando útil). O nível mais à esquerda é sempre uma das áreas raiz.
3. Código único: não reutilizar nome de outra parte; ao criar uma parte nova, registrar no mapa.
4. Toda solicitação, plano e documentação devem citar o código da parte (ex.: `DUAS-CAPITAIS.CONTROLES`).
5. O mapa oficial vive em `docs/nomenclatura.md`, com coluna "âncora no código" (id, seletor, função JS).

## Proposta de áreas raiz e subpartes

| Código | Nome humano | Onde está no código | Subpartes propostas |
|---|---|---|---|
| `TOPO` | Cabeçalho fixo (barra azul piscina) | `<header id="mainHeader">` | `TOPO.LOGO`, `TOPO.MENU`, `TOPO.TELEFONE`, `TOPO.MENU-MOBILE` |
| `HERO` | Banner principal + busca | primeira `<section>` (pt-20) | `HERO.FOTOS`, `HERO.TEXTOS`, `HERO.BUSCA` |
| `HERO.BUSCA` | Caixa de busca flutuante | `.lag-item` da busca | `HERO.BUSCA.ABAS`, `HERO.BUSCA.COMPLETA`, `HERO.BUSCA.CODIGO` |
| `VITRINE` | Seção "Imóveis Selecionados" | `<main id="imoveisSelecionados">` | `VITRINE.CABECALHO`, `VITRINE.FILTRO-CIDADES`, `VITRINE.GRADE`, `VITRINE.VAZIO` |
| `VITRINE.CARD` | Card de imóvel (template JS) | `renderProperties()` | `VITRINE.CARD.FOTO`, `.METADADOS`, `.METRICAS`, `.PRECO`, `.TITULO`, `.RODAPE` |
| `CONSULTORIA` | Faixa "Quer encontrar seu próximo imóvel..." | `<section>` entre `main` e `#quemSomos` | — |
| `SOBRE` | Seção "Sobre Nós" | `<section id="quemSomos">` | `SOBRE.FOTO`, `SOBRE.CARD-FLUTUANTE`, `SOBRE.TEXTO` |
| `DUAS-CAPITAIS` | Seção "De Porto Alegre a Florianópolis" | `<section id="duasCapitais">` | `DUAS-CAPITAIS.FUNDO`, `.CABECALHO`, `.INTRO`, `.COLUNAS`, `.FECHAMENTO`, `.CONTROLES` |
| `NEWSLETTER` | Seção "Receba novidades" | `<section id="contatoSection">` | — |
| `RODAPE` | Rodapé | `<footer>` | `RODAPE.MARCA`, `RODAPE.CONTATO`, `RODAPE.VEJA-TAMBEM`, `RODAPE.BARRA-FINAL` |
| `MODAL-IMOVEL` | Modal de detalhes do imóvel | `<div id="propertyModal">` | `MODAL-IMOVEL.TOPO`, `.MOSAICO`, `.LIGHTBOX`, `.INFO`, `.DESCRICAO`, `.CARACTERISTICAS`, `.LATERAL` |
| `DRAWER-CATALOGO` | Drawer "Explorar Imóveis de Luxo" | `<div id="catalogDrawer">` | `DRAWER-CATALOGO.LISTA-POA`, `.LISTA-FLORIPA`, `.RODAPE` |
| `MODAL-ATENDIMENTO` | Modal "Solicitar Contato" | `<div id="visitModal">` | — |
| `WHATSAPP` | WhatsApp flutuante | wrapper fixo bottom-right | `WHATSAPP.BOTAO`, `WHATSAPP.MENU` |
| `DADOS` | Base de imóveis e imagens | `const PROPERTIES`, `IMG_*` | — |
| `ESTILO` | Tokens, CSS customizado e efeitos | `tailwind.config`, `<style>` | `ESTILO.CORES`, `ESTILO.TIPOGRAFIA`, `ESTILO.EFEITOS` |

## Exemplos de solicitação

- "Em `VITRINE.CARD.RODAPE`, trocar o texto 'Ver detalhes e 5 fotos' por 'Ver detalhes'."
- "Ajustar `DUAS-CAPITAIS.CONTROLES`: aumentar o tempo de troca das fotos."
- "No `MODAL-IMOVEL.LATERAL`, mudar a ordem dos botões."

## Entregáveis (aprovados e executados)

- [x] Criar `docs/nomenclatura.md` com o mapa completo (código, nome, descrição, âncora no código, subpartes, exemplo de uso).
- [x] Linkar em `docs/README.md` (índice) e registrar em `docs/guidelines.md`, `docs/code-standards.md` e `docs/architecture.md`.
- [x] Registrar a regra "toda solicitação/plano cita o código da parte" em `agents.md`, nos agentes (`agents/*.md`) e nas skills de HTML/JS.
- [x] Adicionar `data-part="..."` nas 12 áreas raiz do `index.html` (topo, hero, vitrine, consultoria, sobre, duas-capitais, newsletter, rodape, modal-imovel, drawer-catalogo, modal-atendimento, whatsapp).
- [x] Validar que cada código do mapa aponta para uma âncora existente no `index.html` (54 IDs e funções verificados por script) e que a página carrega com os 12 `data-part` e os 6 cards renderizados.

## Observação

- Nenhum deploy em produção foi realizado. Alterações pré-existentes no repositório (`assets/img/logo-poa-floripa-imoveis.png` e `assets/img/logo-poa-floripa-imoveis-old4.png`) não foram tocadas.
