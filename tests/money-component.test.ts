import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Money } from "../src/components/ui/money";

const render = (props: Parameters<typeof Money>[0]) => renderToStaticMarkup(createElement(Money, props));
const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&nbsp;|\u00a0/g, " ");

describe("Money", () => {
  it("renderiza o valor completo com algarismos tabulares e sem quebra", () => {
    const html = render({ value: 123456n });
    expect(text(html)).toBe("R$ 1.234,56");
    expect(html).toContain("tabular-nums");
    expect(html).toContain("whitespace-nowrap");
    expect(html).toContain('data-money="positive"');
  });

  it("separa símbolo, parte inteira e centavos para a hierarquia tipográfica", () => {
    const html = render({ value: "1500.75", variant: "display" });
    expect(html).toMatch(/class="money-symbol[^"]*text-\[\.5em\][^"]*"[^>]*>R\$/);
    expect(html).toMatch(/class="money-int"[^>]*>1\.500</);
    expect(html).toMatch(/class="money-cents[^"]*text-\[\.56em\][^"]*"[^>]*>,75</);
  });

  it("deixa símbolo e centavos em cor secundária só quando o valor é neutro", () => {
    expect(render({ value: 100n })).toContain("text-muted-foreground");
    const positive = render({ value: 100n, tone: "auto" });
    expect(positive).toContain("text-positive");
    expect(positive).not.toContain("text-muted-foreground");
  });

  it("aplica o tom automático e o sinal tipográfico no negativo", () => {
    const html = render({ value: -4590n, tone: "auto" });
    expect(text(html)).toBe("−R$ 45,90");
    expect(html).toContain("text-negative-on-soft");
    expect(html).toContain('data-money="negative"');
  });

  it("mostra + quando sign=always", () => {
    expect(text(render({ value: 650000n, sign: "always" }))).toBe("+R$ 6.500,00");
  });

  it("mascara o valor quando os saldos estão ocultos", () => {
    const html = render({ value: 999999n, masked: true });
    expect(text(html)).toBe("R$ ••••••");
    expect(html).toContain('data-money="masked"');
    expect(html).not.toContain("9.999");
  });

  it("variante inline herda tamanho e cor do texto ao redor", () => {
    const html = render({ value: 1000n, variant: "inline" });
    expect(html).not.toContain("text-muted-foreground");
    expect(html).not.toContain("em]");
  });

  it("formata dólar e trata valores inválidos como zero", () => {
    expect(text(render({ value: 2500n, currency: "USD" }))).toBe("US$ 25,00");
    expect(text(render({ value: "valor-invalido" }))).toBe("R$ 0,00");
  });

  it("na primeira exibição já mostra o valor final, mesmo com animação ligada", () => {
    expect(text(render({ value: 777700n, animate: true }))).toBe("R$ 7.777,00");
  });
});
