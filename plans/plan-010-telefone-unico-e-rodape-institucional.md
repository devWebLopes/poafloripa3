# Plano 010 — Telefone único e rodapé institucional (Florianópolis)

- **Status:** Implementado e validado (local; sem deploy)
- **Agente líder:** Frontend ([agents/frontend.md](../agents/frontend.md))
- **Apoio:** Conteúdo & Dados, QA & Deploy
- **Solicitação:** unificar telefones em `48 99119-1004`, remover o contato de Porto Alegre e reorganizar o rodapé com CRECI, endereço e a imagem de rodapé.

## Objetivo

1. Trocar todos os telefones exibidos/acionáveis para `48 99119-1004` (`wa.me/5548991191004`).
2. Remover o contato de Porto Alegre dos pontos de conversão.
3. No rodapé, transformar a coluna de contato em bloco institucional (telefone + e-mail + endereço + CRECI) e usar a imagem `logo-poa-floripa-imoveis-rodape` na coluna Marca.

## Decisões confirmadas (com o solicitante)

- Layout do `RODAPE`: **Col 1 Marca** (imagem `logo-poa-floripa-imoveis-rodape` + frase) · **Col 2 Contato/institucional** (telefone + e-mail + CRECI/SC 12028-J + endereço) · **Col 3 "Veja também"** (mantém os 3 links atuais).
- `RODAPE.BARRA-FINAL`: atualizar para `CRECI/SC 12028-J`.

## Mudanças por parte (nomenclatura `docs/nomenclatura.md`)

| Código | Âncora | O que muda |
|---|---|---|
| `TOPO.TELEFONE` | `<a href="...wa.me...">` no `#mainHeader` | `wa.me/5548999990240` → `wa.me/5548991191004`; texto `(48) 99999-0240` → `(48) 99119-1004` |
| `WHATSAPP.MENU` | `#waFloatingMenu` | remover entrada Porto Alegre; Florianópolis com número novo; texto da mensagem contextual |
| `MODAL-IMOVEL.LATERAL` | `openPropertyModal()` (linha ~2041) | `const phone = '5548991191004'` (sem branch por cidade) |
| `RODAPE.MARCA` | primeira coluna do `<footer>` | `src` → `logo-poa-floripa-imoveis-rodape.png` (`width="2172" height="724"`) |
| `RODAPE.CONTATO` | segunda coluna do `<footer>` | remover linha Porto Alegre; telefone novo; adicionar endereço (Rua Procópio Manoel Pires, 84 — Trindade · Florianópolis/SC) e CRECI/SC 12028-J |
| `RODAPE.BARRA-FINAL` | última `div` do `<footer>` | `CRECI RS/SC` → `CRECI/SC 12028-J` |

## Fora de escopo

- Dados de imóveis (`DADOS`), seção "De Porto Alegre a Florianópolis" (`DUAS-CAPITAIS`), drawer e filtros: mantidos — Porto Alegre segue coberta pela operação; apenas o **contato** de POA é removido.
- Frase institucional da coluna Marca continua citando Porto Alegre e Florianópolis.

## Validação

- `skills/qa-validacao-web.md`: conferir header, menu WhatsApp flutuante (1 contato), modal de imóvel (botão WhatsApp aponta o número único) e rodapé (imagem nova, telefone, e-mail, endereço, CRECI) em desktop e mobile.
- Nenhum deploy em produção sem confirmação explícita.
