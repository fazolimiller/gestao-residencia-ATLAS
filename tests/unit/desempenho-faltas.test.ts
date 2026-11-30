import { describe, expect, it } from "vitest";
import {
  anoNaData,
  calcularAtraso,
  contaNoQuadro,
  formatarDuracao,
  horaParaMinutos,
  minutosParaHora,
  podeCancelarRegistro,
  podeEditarRegistro,
  podeExcluirRegistro,
  totaisPorResidente,
  validarMotivo,
  validarRegistro,
  type EntradaRegistro,
} from "@/lib/desempenho/faltas";

const HOJE = "2026-11-30";
const falta: EntradaRegistro = { residenteId: "r1", tipo: "ABSENCE", data: "2026-11-27", previsto: "", chegada: "", comentario: "", justificada: "" };
const atraso: EntradaRegistro = { ...falta, tipo: "LATENESS", previsto: "07:00", chegada: "07:35" };

describe("horários e duração", () => {
  it("converte hh:mm em minutos e volta", () => {
    expect(horaParaMinutos("07:15")).toBe(435);
    expect(horaParaMinutos("19:00")).toBe(1140);
    expect(minutosParaHora(435)).toBe("07:15");
    expect(minutosParaHora(0)).toBe("00:00");
  });

  it("recusa horários inválidos", () => {
    expect(horaParaMinutos("24:00")).toBeNull();
    expect(horaParaMinutos("07:60")).toBeNull();
    expect(horaParaMinutos("7:00")).toBeNull();
    expect(horaParaMinutos("")).toBeNull();
  });

  it("calcula o atraso e exige chegada depois do previsto", () => {
    expect(calcularAtraso(420, 455)).toBe(35);
    expect(calcularAtraso(420, 420)).toEqual({ erro: expect.any(String) });
    expect(calcularAtraso(1140, 1100)).toEqual({ erro: expect.any(String) });
  });

  it("formata a duração em minutos ou horas", () => {
    expect(formatarDuracao(0)).toBe("0 min");
    expect(formatarDuracao(45)).toBe("45 min");
    expect(formatarDuracao(60)).toBe("1h");
    expect(formatarDuracao(205)).toBe("3h25");
    expect(formatarDuracao(605)).toBe("10h05");
  });
});

describe("ano na data do ocorrido", () => {
  it("no mesmo ciclo é o ano atual", () => {
    expect(anoNaData("R2", HOJE, "2026-03-01")).toBe("R2");
    expect(anoNaData("R2", "2027-02-28", "2026-03-01")).toBe("R2");
  });

  it("cada virada de 01/03 entre a data e hoje recua um ano", () => {
    expect(anoNaData("R2", HOJE, "2026-02-28")).toBe("R1");
    expect(anoNaData("R3", HOJE, "2025-02-10")).toBe("R1");
  });

  it("antes do R1 não há ano", () => {
    expect(anoNaData("R1", HOJE, "2026-02-28")).toBeNull();
  });
});

describe("validação do registro", () => {
  it("falta do preceptor: sem horários e sem justificativa", () => {
    expect(validarRegistro({ ...falta, comentario: "  Não avisou. ", justificada: "sim" }, HOJE, false)).toEqual({
      ok: { residenteId: "r1", tipo: "ABSENCE", data: "2026-11-27", previsto: null, chegada: null, atraso: null, comentario: "Não avisou.", justificada: null },
    });
  });

  it("atraso calcula os minutos a partir dos horários", () => {
    const r = validarRegistro(atraso, HOJE, false);
    expect(r).toMatchObject({ ok: { tipo: "LATENESS", previsto: 420, chegada: 455, atraso: 35, comentario: null } });
  });

  it("atraso exige os dois horários e chegada depois do previsto", () => {
    expect(validarRegistro({ ...atraso, previsto: "" }, HOJE, false)).toHaveProperty("erro");
    expect(validarRegistro({ ...atraso, chegada: "" }, HOJE, false)).toHaveProperty("erro");
    expect(validarRegistro({ ...atraso, chegada: "06:50" }, HOJE, false)).toHaveProperty("erro");
  });

  it("não aceita data futura, inválida, tipo desconhecido ou residente vazio", () => {
    expect(validarRegistro({ ...falta, data: "2026-12-01" }, HOJE, false)).toHaveProperty("erro");
    expect(validarRegistro({ ...falta, data: "2026-02-30" }, HOJE, false)).toHaveProperty("erro");
    expect(validarRegistro({ ...falta, tipo: "OUTRO" }, HOJE, false)).toHaveProperty("erro");
    expect(validarRegistro({ ...falta, residenteId: " " }, HOJE, false)).toHaveProperty("erro");
  });

  it("limita o comentário", () => {
    expect(validarRegistro({ ...falta, comentario: "x".repeat(1001) }, HOJE, false)).toHaveProperty("erro");
  });

  it("a coordenação precisa dizer se é justificada", () => {
    expect(validarRegistro(falta, HOJE, true)).toHaveProperty("erro");
    expect(validarRegistro({ ...falta, justificada: "sim" }, HOJE, true)).toMatchObject({ ok: { justificada: true } });
    expect(validarRegistro({ ...atraso, justificada: "nao" }, HOJE, true)).toMatchObject({ ok: { justificada: false } });
  });

  it("motivo obrigatório e limitado", () => {
    expect(validarMotivo("  ")).toHaveProperty("erro");
    expect(validarMotivo("Data errada")).toEqual({ ok: "Data errada" });
    expect(validarMotivo("x".repeat(501))).toHaveProperty("erro");
  });
});

describe("quem edita, cancela e exclui", () => {
  const preceptor = { id: "p1", coordenacao: false };
  const outro = { id: "p2", coordenacao: false };
  const coord = { id: "c1", coordenacao: true };
  const pendente = { reporterId: "p1", status: "PENDING" as const };
  const aceito = { reporterId: "p1", status: "ACCEPTED" as const };
  const recusado = { reporterId: "p1", status: "REJECTED" as const };

  it("o preceptor edita e cancela só o próprio registro pendente", () => {
    expect(podeEditarRegistro(preceptor, pendente)).toBe(true);
    expect(podeCancelarRegistro(preceptor, pendente)).toBe(true);
    expect(podeEditarRegistro(outro, pendente)).toBe(false);
    expect(podeCancelarRegistro(outro, pendente)).toBe(false);
    expect(podeEditarRegistro(preceptor, aceito)).toBe(false);
    expect(podeCancelarRegistro(preceptor, aceito)).toBe(false);
    expect(podeExcluirRegistro(preceptor, aceito)).toBe(false);
  });

  it("a coordenação edita pendentes e aceitos e exclui aceitos", () => {
    expect(podeEditarRegistro(coord, pendente)).toBe(true);
    expect(podeEditarRegistro(coord, aceito)).toBe(true);
    expect(podeExcluirRegistro(coord, aceito)).toBe(true);
    expect(podeExcluirRegistro(coord, pendente)).toBe(false);
    expect(podeEditarRegistro(coord, recusado)).toBe(false);
  });
});

describe("totais do quadro", () => {
  const base = { residentId: "a", kind: "LATENESS" as const, status: "ACCEPTED" as const, justified: false, residentYear: "R1" as const, lateMinutes: 30 };

  it("só aceitos e injustificados contam", () => {
    expect(contaNoQuadro({ status: "ACCEPTED", justified: false })).toBe(true);
    expect(contaNoQuadro({ status: "ACCEPTED", justified: true })).toBe(false);
    expect(contaNoQuadro({ status: "PENDING", justified: null })).toBe(false);
    expect(contaNoQuadro({ status: "REJECTED", justified: null })).toBe(false);
  });

  it("soma faltas, atrasos e minutos por residente", () => {
    const totais = totaisPorResidente([
      base,
      { ...base, lateMinutes: 95 },
      { ...base, kind: "ABSENCE", lateMinutes: null },
      { ...base, justified: true, lateMinutes: 600 },
      { ...base, status: "PENDING", justified: null },
      { ...base, residentId: "b", kind: "ABSENCE", lateMinutes: null },
    ]);
    expect(totais.get("a")).toEqual({ faltas: 1, atrasos: 2, minutosAtraso: 125 });
    expect(totais.get("b")).toEqual({ faltas: 1, atrasos: 0, minutosAtraso: 0 });
  });

  it("filtra pelo ano na data do ocorrido", () => {
    const totais = totaisPorResidente([base, { ...base, residentYear: "R2", lateMinutes: 10 }], "R2");
    expect(totais.get("a")).toEqual({ faltas: 0, atrasos: 1, minutosAtraso: 10 });
  });
});
