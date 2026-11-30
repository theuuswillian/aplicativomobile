# Logos de estabelecimentos

Azulejos quadrados usados para identificar o estabelecimento de um lançamento (lista de lançamentos,
lançamentos recentes, prévia de importação e formulário de novo lançamento).

## Fonte e licença

- **simple-icons** — https://github.com/simple-icons/simple-icons — ícones sob **CC0 1.0** (domínio público).
  `npm run sync:logos` (`scripts/sync-brand-logos.mjs`) transforma cada ícone em um azulejo 100×100 no **mesmo estilo
  dos bancos (react-bancos)**: fundo na cor oficial da marca, marca branca (ou escura em fundos claros) centralizada
  com margem uniforme. Metadados em `scripts/brand-sources/merchants.json`.
  Marcas: Uber, Uber Eats, Shopee, Netflix, Spotify, Max (HBO Max), YouTube, Apple, Google, Airbnb, Booking.com,
  Shell, McDonald's, Burger King, Starbucks, Steam, PlayStation, KFC, PayPal, Twitch, Deezer, Crunchyroll,
  Paramount+, Duolingo, Dropbox, Notion, Zoom, AliExpress, IKEA, Nike, adidas, Zara, Uniqlo, trivago, Expedia,
  GitHub, Epic Games, Discord e Anthropic.
- **Wikimedia Commons (domínio público)** — marcas brasileiras sem vetor em simple-icons nem em react-bancos.
  Os arquivos originais estão marcados no Commons como **{{PD-textlogo}}** (logotipo formado só por texto e formas
  simples, sem originalidade suficiente para proteção autoral) e **{{Trademarked}}**. Os originais ficam sem
  alteração em `scripts/brand-sources/commons/` e `scripts/commons-merchant-tiles.mjs` os embrulha no mesmo azulejo
  100×100 (fundo na cor da marca; quando a marca vai sobre a própria cor, ela é trocada por branco):

  | Azulejo | Original no Commons | Licença |
  |---|---|---|
  | `vivo.svg` (Vivo, operadora — Telefônica Brasil) | https://commons.wikimedia.org/wiki/File:Vivo_(Brazil)_logo.svg | Domínio público (PD-textlogo), marca registrada |
  | `claro.svg` | https://commons.wikimedia.org/wiki/File:Logo_de_Claro.svg | Domínio público (PD-textlogo), marca registrada |
  | `tim.svg` | https://commons.wikimedia.org/wiki/File:TIM_logo_(2016-present).svg | Domínio público (PD-textlogo), marca registrada |
  | `smartfit.svg` | https://commons.wikimedia.org/wiki/File:Smart_Fit_logo.svg | Domínio público (PD-textlogo, PD-shape), marca registrada |
  | `mercadolivre.svg` | https://commons.wikimedia.org/wiki/File:Mercado_Livre_wordmark_(Portuguese_version).svg | Domínio público (PD-textlogo), marca registrada |
  | `gol.svg` | https://commons.wikimedia.org/wiki/File:Gol_Linhas_A%C3%A9reas_Inteligentes_logo_(2015,_without_the_slogan).svg | Domínio público (PD-textlogo), marca registrada |

  O `vivo` de simple-icons é a fabricante chinesa de celulares, não a operadora, e por isso não é usado.
- Marcas brasileiras que já existem em **react-bancos** (MIT) usam o azulejo de `public/banks/`: 99 (99Pay), iFood,
  Rappi, Amazon, Amazon Prime, Carrefour, Atacadão, Decolar, LATAM, Azul, Americanas, Magalu, Casas Bahia, KaBuM!,
  Samsung, Havan, Renner, C&A, Riachuelo, Pernambucanas e Marisa.
- O reconhecimento por descrição (aliases e expressões regulares) fica em `src/data/merchant-catalog.ts`.
  Quando nenhum estabelecimento é reconhecido, o app mostra o ícone da categoria.

## Aviso de marcas

As marcas e logotipos pertencem aos respectivos titulares. A licença CC0/MIT (ou o domínio público, no caso do Commons) cobre os arquivos, não os direitos
de marca (as diretrizes de cada marca continuam valendo). O uso é apenas identificativo e não indica parceria,
patrocínio ou endosso.
