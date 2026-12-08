import { describe, expect, it } from "vitest";
import {
  groupOvertimeByMonth,
  overtimeMonthKey,
  overtimeMonthLabel,
  overtimePreviewCents,
  type OvertimeEntryLike,
} from "../src/domain/overtime";

function entry(partial: Partial<OvertimeEntryLike> & { id: string }): OvertimeEntryLike {
  return {
    work_date: "2026-11-13",
    hours: 3,
    hourly_rate: "30.00",
    premium_percent: 0,
    expected_amount: "90.00",
    description: null,
    status: "pending",
    ...partial,
  };
}

describe("overtimeMonthKey / overtimeMonthLabel", () => {
  it("extrai o ano-mês da data trabalhada", () => {
    expect(overtimeMonthKey("2026-11-13")).toBe("2026-11");
    expect(overtimeMonthKey("13/11/2026")).toBeNull();
    expect(overtimeMonthKey("")).toBeNull();
  });

  it("rotula o mês em pt-BR", () => {
    expect(overtimeMonthLabel("2026-11")).toBe("Novembro 2026");
    expect(overtimeMonthLabel("2026-01")).toBe("Janeiro 2026");
    expect(overtimeMonthLabel("invalido")).toBe("invalido");
  });
});

describe("groupOvertimeByMonth", () => {
  it("agrupa por mês, do mais recente para o mais antigo", () => {
    const groups = groupOvertimeByMonth([
      entry({ id: "a", work_date: "2026-10-05" }),
      entry({ id: "b", work_date: "2026-11-13" }),
      entry({ id: "c", work_date: "2026-11-01" }),
    ]);
    expect(groups.map((group) => group.key)).toEqual(["2026-11", "2026-10"]);
    expect(groups[0].entries.map((item) => item.id)).toEqual(["b", "c"]);
    expect(groups[0].label).toBe("Novembro 2026");
  });

  it("soma horas e valores pendentes em centavos exatos", () => {
    const groups = groupOvertimeByMonth([
      entry({ id: "a", hours: 3, expected_amount: "90.00" }),
      entry({ id: "b", hours: 2.5, expected_amount: "75.00" }),
      entry({ id: "c", hours: 1, expected_amount: "30.00", premium_percent: 50 }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].pendingHours).toBe(6.5);
    expect(groups[0].pendingAmountCents).toBe(19500n);
    expect(groups[0].closed).toBe(false);
  });

  it("calcula a barra de progresso com o que já foi convertido", () => {
    const groups = groupOvertimeByMonth([
      entry({ id: "a", expected_amount: "270.00" }),
      entry({ id: "b", expected_amount: "240.00", status: "converted" }),
    ]);
    expect(groups[0].pendingAmountCents).toBe(27000n);
    expect(groups[0].convertedAmountCents).toBe(24000n);
    expect(groups[0].convertedHours).toBe(3);
    // 240 / (270 + 240) = 47,058...% -> 47,1% com uma casa decimal.
    expect(groups[0].convertedPercent).toBe(47.1);
    expect(groups[0].closed).toBe(false);
  });

  it("marca o mês como fechado quando não há nada pendente", () => {
    const groups = groupOvertimeByMonth([
      entry({ id: "a", expected_amount: "240.00", status: "converted" }),
    ]);
    expect(groups[0].closed).toBe(true);
    expect(groups[0].convertedPercent).toBe(100);
    expect(groups[0].pendingAmountCents).toBe(0n);
  });

  it("ignora registros arquivados e datas inválidas", () => {
    const groups = groupOvertimeByMonth([
      entry({ id: "a", status: "archived" }),
      entry({ id: "b", work_date: "sem-data" }),
    ]);
    expect(groups).toEqual([]);
  });

  it("devolve lista vazia sem registros", () => {
    expect(groupOvertimeByMonth([])).toEqual([]);
  });
});

describe("overtimePreviewCents", () => {
  it("replica a conta do banco: horas x valor da hora x (1 + adicional)", () => {
    expect(overtimePreviewCents("3", "30,00", "0")).toBe(9000n);
    expect(overtimePreviewCents("3", "30,00", "50")).toBe(13500n);
    expect(overtimePreviewCents("2,5", "30,00", "100")).toBe(15000n);
    expect(overtimePreviewCents("1", "33,33", "0")).toBe(3333n);
  });

  it("arredonda meio centavo para cima, como o round do Postgres", () => {
    // 1 h x R$ 10,005 não é um valor válido (só 2 casas), mas 0,5 h x R$ 0,01 = R$ 0,005.
    expect(overtimePreviewCents("0,5", "0,01", "0")).toBe(1n);
  });

  it("rejeita entradas inválidas com null", () => {
    expect(overtimePreviewCents("", "30,00", "0")).toBeNull();
    expect(overtimePreviewCents("0", "30,00", "0")).toBeNull();
    expect(overtimePreviewCents("25", "30,00", "0")).toBeNull();
    expect(overtimePreviewCents("3", "0,00", "0")).toBeNull();
    expect(overtimePreviewCents("3", "abc", "0")).toBeNull();
    expect(overtimePreviewCents("3", "30,00", "501")).toBeNull();
    expect(overtimePreviewCents("3", "30,00", "-10")).toBeNull();
  });
});
