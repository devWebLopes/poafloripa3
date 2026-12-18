# Plano 008 — Clarear as fotos de fundo da seção Duas Capitais

- **Status:** Implementado em 17/12/2026 (local; sem deploy em produção)
- **Agente líder:** Frontend ([agents/frontend.md](../agents/frontend.md))
- **Apoio:** QA & Deploy
- **Skills:** tailwind-design-system, qa-validacao-web
- **Escopo:** `DUAS-CAPITAIS.FUNDO` (`.dc-photo-band`, `.dc-slide`, `.dc-media`, `.dc-veil`) em `index.html`; atualização de `docs/design-system.md`

## Solicitação

> "Preciso que as fotos em `DUAS-CAPITAIS.FUNDO` fiquem mais claras, está tudo em um tom mais escuro."

## Diagnóstico

1. As quatro fotos de fundo são, por natureza, noturnas/crepusculares (`duas-capitais-poa-noturna`, `floripa-praia`, `poa-gasometro`, `floripa-ponte`), o que já entrega pouco brilho.
2. O véu `.dc-veil` somava duas camadas escuras fortes:
   - radial `rgba(4,27,36,0.30 → 0.62)`
   - linear `rgba(4,27,36,0.58 → 0.36 → 0.68)`
   - resultado: ~70% de escurecimento no centro da seção.
3. Não havia nenhum ajuste de luminosidade/saturação nas próprias fotos (`.dc-media`).

## Solução

1. **Véu mais leve** em `.dc-veil` (ajustado para um segundo nível de clareamento a pedido do cliente), preservando a borda superior mais densa (leitura do título branco) e clareando o miolo:
   - radial `rgba(4,27,36,0.05 → 0.30)`
   - linear `rgba(4,27,36,0.52 → 0.26 → 0.08 → 0.38)`
2. **Realce das fotos** em `.dc-media`: `filter: brightness(1.24) saturate(1.08)` (ganho de luz e cor sem estourar os pontos de luz noturnos).
3. Nenhuma dependência nova, nenhum texto alterado e nenhum card modificado (as molduras de vidro continuam garantindo o contraste AA do texto).

## Checklist de Validação (QA)

- [x] Fotos de fundo visivelmente mais claras e coloridas nos quatro slides.
- [x] Título, pílula de cidades e controles permanecem legíveis sobre o fundo (véu superior mantido).
- [x] Crossfade, Ken Burns, pausa e indicadores sem alteração de comportamento.
- [x] Sem overflow horizontal (`scrollWidth === clientWidth`).
- [x] Nenhuma dependência nova e sem deploy em produção.
