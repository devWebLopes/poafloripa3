# Arquitetura

## Estado atual
```
poaflorpia3/
├── index.html   # ~1 MB, 1483 linhas: HTML + CSS + JS + dados
├── vercel.json
└── README.md
```

## Estrutura alvo (sem build, compatível com Vercel estático)
```
├── index.html
├── assets/
│   ├── css/styles.css
│   ├── js/
│   │   ├── data.js        # array de imóveis
│   │   ├── filters.js     # busca, ordenação, código
│   │   ├── render.js      # cards, modal, drawer
│   │   ├── effects.js     # hero, float, lag scroll
│   │   └── main.js        # init
│   └── img/               # imagens extraídas (WebP)
└── vercel.json
```

## Decisões
- Manter **sem build** (CDN + ES modules nativos `<script type="module">`).
- Imagens base64 → arquivos em `assets/img/` em WebP, com `loading="lazy"` e `width/height`.
- Estado global mínimo: lista filtrada + imóvel ativo.
- Funções chamadas por `onclick` inline devem ser expostas em `window` ou migradas para `addEventListener`.
- Tailwind CDN é aceitável para este escopo; se performance for crítica, migrar para build do Tailwind (decisão a registrar em plano).
- Desde a Onda 1 de 13/11/2026 (PRD em `docs/prd-alteracoes-site-2026-11-13.md`), o **drawer do catálogo não tem entrada no desktop**: é aberto apenas pelo botão "Menu" (`lg:hidden`), no mobile. Decisão D-04 registrada no plano 003.
- Desde 18/11/2026 existe a seção editorial `#duasCapitais` ("De Porto Alegre a Florianópolis") entre `#quemSomos` e `#contatoSection`, com texto sempre visível (D-07/D-09). Desde 21/11/2026 ela usa fundo fotográfico integral alternado (4 WebP em `assets/img/duas-capitais-*.webp`), crossfade, Ken Burns próprio, controles de pausa/seleção e `prefers-reduced-motion`, conforme [PRD](prd-secao-duas-capitais.md) e [plano 004](../plans/plan-004-prd-secao-duas-capitais.md). Implementação validada apenas em local/preview; produção pendente de D-DC-02/03/04.
- A marca do header e do rodapé é uma composição em texto + SVG inline ("Poa + casinha + Floripa", com "Imóveis" centralizado). O ativo final (SVG/PNG) substitui a composição sem mudar o layout.
- Desde 16/12/2026 cada parte do site tem código oficial em [nomenclatura.md](nomenclatura.md) (ex.: `TOPO`, `HERO.BUSCA`, `VITRINE.CARD.RODAPE`, `DUAS-CAPITAIS.CONTROLES`), e as áreas raiz do `index.html` carregam `data-part="..."` para localização direta (plano 007).
