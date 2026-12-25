# Documentação — Poa Floripa Imóveis

Site WEB estático de imóveis de médio/alto padrão **exclusivamente para venda** em Porto Alegre e Florianópolis.

## Stack (detectada no código)
| Camada | Tecnologia |
|---|---|
| Estrutura | HTML5 semântico (`index.html`, página única) |
| Estilo | Tailwind CSS via CDN + `<style>` customizado |
| Lógica | JavaScript puro (Vanilla), sem build |
| Ícones | Lucide (CDN) |
| Fontes | Cormorant Garamond (serif) + Plus Jakarta Sans (sans) |
| Deploy | Vercel (`vercel.json`: `cleanUrls`, `trailingSlash: false`) |

## Arquitetura
- SPA de arquivo único: header fixo, hero com Ken Burns, busca (completa / por código), grade de imóveis renderizada via JS, modal de detalhes com mosaico de 5 fotos, drawer de catálogo, modal de contato, newsletter e rodapé.
- Dados dos imóveis ficam em JS dentro do `index.html` (imagens possivelmente em base64, causa do tamanho de ~1 MB).
- Sem backend: formulários são simulados no cliente; WhatsApp via `wa.me`.

## Índice
| Arquivo | Conteúdo |
|---|---|
| [guidelines.md](guidelines.md) | Regras gerais, marca, conteúdo e fluxo de trabalho |
| [nomenclatura.md](nomenclatura.md) | Nomes oficiais das partes do site (`TOPO`, `HERO.BUSCA`, `VITRINE.CARD`…) e mapa para o código |
| [architecture.md](architecture.md) | Estrutura atual, alvo e decisões |
| [code-standards.md](code-standards.md) | Padrões de HTML, CSS, JS e acessibilidade |
| [design-system.md](design-system.md) | Cores, tipografia, efeitos |
| [deploy.md](deploy.md) | Publicação e validação |
| [prd-evolucao-producao.md](prd-evolucao-producao.md) | Requisitos para catálogo, CMS, fotos e operação em produção |
| [prd-alteracoes-site-2026-11-13.md](prd-alteracoes-site-2026-11-13.md) | PRD das alterações solicitadas em 13/11/2026 (marca, cor, filtros, textos e nova seção) |
| [prd-secao-duas-capitais.md](prd-secao-duas-capitais.md) | PRD do fundo fotográfico alternado, movimento e nova hierarquia da seção “Porto Alegre & Florianópolis” |
| [status-levantamento-alteracoes-2026-12-17.md](status-levantamento-alteracoes-2026-12-17.md) | Auditoria do que foi implementado no código a partir do levantamento de 13/11/2026 |
| [prd_painel_admin_imoveis_v2.md](prd_painel_admin_imoveis_v2.md) | PRD v2 do painel administrativo `/admin` com Supabase, MCP e arquitetura multi-agente |
| [status-painel-admin-2026-12-22.md](status-painel-admin-2026-12-22.md) | Análise de ponto da situação do PRD v2 do painel admin: etapas concluídas, bloqueios e próximos passos |
| [prd-leads-newsletter-atendimento.md](prd-leads-newsletter-atendimento.md) | PRD de captura de leads (`NEWSLETTER` e `MODAL-ATENDIMENTO`) com persistência no Supabase e listagem em `/admin/leads` |
