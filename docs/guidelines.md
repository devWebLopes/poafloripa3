# Diretrizes Gerais

## Regras de negócio
- Apenas **venda** (nunca aluguel). Filtro "Finalidade" só tem "Comprar".
- Cidades: Porto Alegre e Florianópolis.
- Tipos: Sobrado, Cobertura, Apartamento, Condomínio.
- Cada imóvel tem código numérico, 5 fotos (mosaico), preço, condomínio, IPTU, características.
- Contatos: POA (51) 99999-0149; Floripa (48) 99999-0240; WhatsApp `5548999990240`.

## Marca
- Azul Piscina `#00B4D8` (primário), Azul Oceânico `#007791` (secundário), Petróleo `#072A36`, vermelho da casinha `#D62828` (só no logo).
- Barra superior usa o token próprio `#12B8D8` com texto petróleo `#072A36` (decisões D-02/D-03). Fora da barra, o azul primário segue `#00B4D8`.
- Tom: minimalista, sofisticado, inspirado em fernandasardaimoveis.com.br.

## Fluxo de trabalho
1. Ler `agents.md`, este diretório e `docs/nomenclatura.md`.
2. Escolher agente em `agents/README.md` e um plano em `plans/`.
3. Citar nos planos, PRDs e solicitações o código da parte afetada (ex.: `DUAS-CAPITAIS.CONTROLES`), conforme `docs/nomenclatura.md`.
4. Alterações pequenas e reversíveis; commits atômicos.
5. Partes novas devem ser registradas em `docs/nomenclatura.md` e, se forem áreas raiz em HTML, receber `data-part="codigo-em-minusculas"`.
6. Validar em navegador (desktop + mobile) antes de entregar.
7. Nunca remover efeitos visuais existentes (Ken Burns, flutuantes, lag scroll, hover) sem pedido.
