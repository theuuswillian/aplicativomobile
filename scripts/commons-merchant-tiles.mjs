// Azulejos de estabelecimentos brasileiros que não existem em simple-icons nem em react-bancos.
// Fonte: Wikimedia Commons, arquivos marcados como domínio público ({{PD-textlogo}}, logotipos só com
// texto/formas simples) e {{Trademarked}}. Os originais ficam sem alteração em
// scripts/brand-sources/commons/; aqui eles são embrulhados no MESMO azulejo 100×100 dos bancos
// (fundo na cor da marca, marca centralizada com margem) e, quando a marca vai sobre a própria cor,
// a cor da marca é trocada por branco. Rodar: node scripts/commons-merchant-tiles.mjs
// (também é chamado por scripts/sync-brand-logos.mjs).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const COMMONS_MERCHANTS = [
  {
    slug: "vivo", title: "Vivo", background: "#660099", recolor: { "#660099": "#ffffff" }, box: 78,
    source: "https://commons.wikimedia.org/wiki/File:Vivo_(Brazil)_logo.svg",
  },
  {
    slug: "claro", title: "Claro", background: "#e30613", recolor: { "#E30613": "#ffffff" }, box: 76,
    source: "https://commons.wikimedia.org/wiki/File:Logo_de_Claro.svg",
  },
  {
    slug: "tim", title: "TIM", background: "#ffffff", recolor: {}, box: 76,
    source: "https://commons.wikimedia.org/wiki/File:TIM_logo_(2016-present).svg",
  },
  {
    slug: "smartfit", title: "Smart Fit", background: "#000000", recolor: { "#000000": "#ffffff" }, box: 76,
    source: "https://commons.wikimedia.org/wiki/File:Smart_Fit_logo.svg",
  },
  {
    slug: "mercadolivre", title: "Mercado Livre", background: "#ffe600", recolor: {}, box: 76,
    source: "https://commons.wikimedia.org/wiki/File:Mercado_Livre_wordmark_(Portuguese_version).svg",
  },
  {
    slug: "gol", title: "GOL", background: "#ff7020", recolor: { "#FF7020": "#ffffff" }, box: 72,
    source: "https://commons.wikimedia.org/wiki/File:Gol_Linhas_A%C3%A9reas_Inteligentes_logo_(2015,_without_the_slogan).svg",
  },
];

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Remove cabeçalhos, metadados e atributos de editores (Inkscape/Sodipodi/RDF) do SVG original. */
function cleanInner(raw) {
  const rootMatch = /<svg\b[^>]*>/i.exec(raw);
  if (!rootMatch) throw new Error("SVG sem elemento raiz");
  const viewBox = /\bviewBox="([^"]+)"/i.exec(rootMatch[0])?.[1];
  if (!viewBox) throw new Error("SVG sem viewBox");
  let inner = raw.slice(rootMatch.index + rootMatch[0].length).replace(/<\/svg>\s*$/i, "");
  inner = inner
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<metadata\b[\s\S]*?<\/metadata>/gi, "")
    .replace(/<title\b[\s\S]*?<\/title>/gi, "")
    .replace(/<sodipodi:namedview\b[\s\S]*?(?:\/>|<\/sodipodi:namedview>)/gi, "")
    .replace(/\s(?:sodipodi|inkscape|rdf|dc|cc):[\w-]+="[^"]*"/gi, "")
    .replace(/\sdata-name="[^"]*"/gi, "")
    .replace(/\n\s*\n/g, "\n")
    .trim();
  if (/<script|foreignObject|\bon\w+=|href="http/i.test(inner)) throw new Error("SVG com conteúdo ativo ou externo");
  return { viewBox, inner };
}

/** Gera o azulejo 100×100 de uma marca a partir do original do Commons. */
export function buildCommonsTile(raw, brand) {
  let { viewBox, inner } = cleanInner(raw);
  for (const [from, to] of Object.entries(brand.recolor)) {
    inner = inner.replace(new RegExp(escapeRegExp(from), "gi"), to);
  }
  const offset = (100 - brand.box) / 2;
  // Os ids internos ganham o prefixo da marca para não colidirem se dois azulejos forem embutidos juntos.
  inner = inner.replace(/\bid="([^"]+)"/g, `id="${brand.slug}-$1"`).replace(/url\(#([^)]+)\)/g, `url(#${brand.slug}-$1)`)
    .replace(/xlink:href="#([^"]+)"/g, `xlink:href="#${brand.slug}-$1"`);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 100" role="img"><title>${brand.title}</title><rect width="100" height="100" fill="${brand.background}"/><svg x="${offset}" y="${offset}" width="${brand.box}" height="${brand.box}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet">${inner}</svg></svg>\n`;
}

export function writeCommonsTiles(root = process.cwd()) {
  const meta = {};
  for (const brand of COMMONS_MERCHANTS) {
    const raw = readFileSync(join(root, "scripts/brand-sources/commons", `${brand.slug}.svg`), "utf8");
    writeFileSync(join(root, "public/merchants", `${brand.slug}.svg`), buildCommonsTile(raw, brand));
    meta[brand.slug] = { title: brand.title, hex: brand.background, source: brand.source, license: "Public domain (PD-textlogo), trademarked" };
  }
  return meta;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const meta = writeCommonsTiles();
  console.log(`estabelecimentos (Wikimedia Commons, domínio público): ${Object.keys(meta).length}`);
}
