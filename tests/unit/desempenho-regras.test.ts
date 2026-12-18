import { describe, expect, it } from "vitest";
import {
  abaixoDoMinimo,
  anosOferecidos,
  formatarNota,
  lerNota,
  chavePeriodo,
  intervaloDoPeriodo,
  lerChavePeriodo,
  nomeDoPeriodo,
  numerosDoPeriodo,
  periodoDaData,
  periodoDoQuadrimestre,
  periodoDoSemestre,
  quadrimestreDaData,
  rotuloPeriodo,
  rotuloSemestre,
  semestreDaData,
  rotuloAnoResidencia,
  rotuloQuadrimestre,
  situacaoDoQuadrimestre,
  validarParametros,
  fimDoAvisoFeedback,
  MESES_AVISO_FEEDBACK,
} from "@/lib/desempenho/regras";

describe("quadrimestres do ano da residência (março a fevereiro)", () => {
  it("calcula o período de cada quadrimestre", () => {
    expect(periodoDoQuadrimestre(2026, 1)).toEqual({ inicio: "2026-03-01", fim: "2026-06-30" });
    expect(periodoDoQuadrimestre(2026, 2)).toEqual({ inicio: "2026-07-01", fim: "2026-10-31" });
    expect(periodoDoQuadrimestre(2026, 3)).toEqual({ inicio: "2026-11-01", fim: "2027-02-28" });
  });

  it("o 3º quadrimestre termina em 29 de fevereiro em ano bissexto", () => {
    expect(periodoDoQuadrimestre(2027, 3).fim).toBe("2028-02-29");
  });

  it("acha o quadrimestre de uma data, inclusive janeiro e fevereiro do ano seguinte", () => {
    expect(quadrimestreDaData("2026-03-01")).toEqual({ anoInicio: 2026, numero: 1 });
    expect(quadrimestreDaData("2026-06-30")).toEqual({ anoInicio: 2026, numero: 1 });
    expect(quadrimestreDaData("2026-07-01")).toEqual({ anoInicio: 2026, numero: 2 });
    expect(quadrimestreDaData("2026-10-31")).toEqual({ anoInicio: 2026, numero: 2 });
    expect(quadrimestreDaData("2026-11-26")).toEqual({ anoInicio: 2026, numero: 3 });
    expect(quadrimestreDaData("2027-02-28")).toEqual({ anoInicio: 2026, numero: 3 });
  });

  it("período e data concordam em todos os dias do ano", () => {
    for (const numero of [1, 2, 3] as const) {
      const { inicio, fim } = periodoDoQuadrimestre(2026, numero);
      expect(quadrimestreDaData(inicio)).toEqual({ anoInicio: 2026, numero });
      expect(quadrimestreDaData(fim)).toEqual({ anoInicio: 2026, numero });
    }
  });

  it("oferece o ano atual e os cinco seguintes, sem anos anteriores", () => {
    expect(anosOferecidos("2026-11-26")).toEqual([2026, 2027, 2028, 2029, 2030, 2031]);
    // Em fevereiro ainda estamos no ano da residência que começou no ano anterior.
    expect(anosOferecidos("2027-02-10")[0]).toBe(2026);
    expect(anosOferecidos("2027-03-01")[0]).toBe(2027);
  });

  it("diz se o quadrimestre está encerrado, em andamento ou no futuro, com o progresso em dias", () => {
    expect(situacaoDoQuadrimestre(2026, 2, "2026-11-26")).toMatchObject({ situacao: "encerrado", diasRestantes: 0 });
    expect(situacaoDoQuadrimestre(2026, 1, "2026-02-28")).toMatchObject({ situacao: "futuro", diasDecorridos: 0 });
    // 3º de 2026/2027: 01/11/2026 a 28/02/2027 = 120 dias; em 26/11 passaram 26 e faltam 94.
    expect(situacaoDoQuadrimestre(2026, 3, "2026-11-26")).toEqual({
      situacao: "em_andamento",
      diasTotais: 120,
      diasDecorridos: 26,
      diasRestantes: 94,
    });
    // Primeiro e último dia contam como em andamento.
    expect(situacaoDoQuadrimestre(2026, 1, "2026-03-01")).toMatchObject({ situacao: "em_andamento", diasDecorridos: 1 });
    expect(situacaoDoQuadrimestre(2026, 1, "2026-06-30")).toMatchObject({ situacao: "em_andamento", diasRestantes: 0 });
  });

  it("monta os rótulos", () => {
    expect(rotuloQuadrimestre(1)).toBe("1º Quadrimestre");
    expect(rotuloAnoResidencia(2026)).toBe("2026/2027");
  });
});

describe("notas de 0 a 10", () => {
  it("aceita vírgula ou ponto e até duas casas", () => {
    expect(lerNota("7")).toBe(7);
    expect(lerNota("7,5")).toBe(7.5);
    expect(lerNota(" 8.25 ")).toBe(8.25);
    expect(lerNota("10")).toBe(10);
    expect(lerNota("0")).toBe(0);
  });

  it("recusa notas fora da escala ou mal escritas", () => {
    for (const t of ["", "10,5", "11", "-1", "7,555", "abc", "7,", "1e1"]) expect(lerNota(t)).toBeNull();
  });

  it("formata com duas casas e vírgula", () => {
    expect(formatarNota(7)).toBe("7,00");
    expect(formatarNota(6.5)).toBe("6,50");
  });

  it("abaixo da nota mínima é estritamente menor (7,00 aprova)", () => {
    expect(abaixoDoMinimo(6.99, 7)).toBe(true);
    expect(abaixoDoMinimo(7, 7)).toBe(false);
    expect(abaixoDoMinimo(6.999, 7)).toBe(false); // exibida como 7,00
  });
});

describe("parâmetros do Desempenho", () => {
  it("aceita os valores decididos pela coordenação", () => {
    expect(validarParametros({ notaMinima: "7", pesoCoordenador: "10", pesoPreceptor: "1" })).toEqual({
      ok: { notaMinima: 7, pesoCoordenador: 10, pesoPreceptor: 1 },
    });
  });

  it("recusa nota mínima ou pesos inválidos", () => {
    expect(validarParametros({ notaMinima: "12", pesoCoordenador: "10", pesoPreceptor: "1" })).toHaveProperty("erro");
    expect(validarParametros({ notaMinima: "7", pesoCoordenador: "0", pesoPreceptor: "1" })).toHaveProperty("erro");
    expect(validarParametros({ notaMinima: "7", pesoCoordenador: "10", pesoPreceptor: "1,5" })).toHaveProperty("erro");
    expect(validarParametros({ notaMinima: "7", pesoCoordenador: "101", pesoPreceptor: "1" })).toHaveProperty("erro");
  });
});

describe("semestres do Feedback (1º março a agosto, 2º setembro a fevereiro)", () => {
  it("datas de cada semestre, com fevereiro bissexto", () => {
    expect(periodoDoSemestre(2026, 1)).toEqual({ inicio: "2026-03-01", fim: "2026-08-31" });
    expect(periodoDoSemestre(2026, 2)).toEqual({ inicio: "2026-09-01", fim: "2027-02-28" });
    expect(periodoDoSemestre(2027, 2)).toEqual({ inicio: "2027-09-01", fim: "2028-02-29" });
  });

  it("em que semestre cai uma data", () => {
    expect(semestreDaData("2026-03-01")).toEqual({ anoInicio: 2026, numero: 1 });
    expect(semestreDaData("2026-08-31")).toEqual({ anoInicio: 2026, numero: 1 });
    expect(semestreDaData("2026-09-01")).toEqual({ anoInicio: 2026, numero: 2 });
    expect(semestreDaData("2026-12-04")).toEqual({ anoInicio: 2026, numero: 2 });
    expect(semestreDaData("2027-02-28")).toEqual({ anoInicio: 2026, numero: 2 });
  });

  it("rótulos", () => {
    expect(rotuloSemestre(1)).toBe("1º Semestre");
    expect(rotuloPeriodo("FEEDBACK", 2)).toBe("2º Semestre");
    expect(rotuloPeriodo("EVALUATION", 3)).toBe("3º Quadrimestre");
    expect(nomeDoPeriodo("FEEDBACK")).toBe("semestre");
    expect(nomeDoPeriodo("EVALUATION")).toBe("quadrimestre");
  });
});

describe("período da rodada (quadrimestre na Avaliação, semestre no Feedback)", () => {
  it("números e intervalos por tipo", () => {
    expect(numerosDoPeriodo("EVALUATION")).toEqual([1, 2, 3]);
    expect(numerosDoPeriodo("FEEDBACK")).toEqual([1, 2]);
    expect(intervaloDoPeriodo("EVALUATION", 2026, 2)).toEqual({ inicio: "2026-07-01", fim: "2026-10-31" });
    expect(intervaloDoPeriodo("FEEDBACK", 2026, 2)).toEqual({ inicio: "2026-09-01", fim: "2027-02-28" });
    expect(periodoDaData("EVALUATION", "2026-09-15")).toEqual({ anoInicio: 2026, numero: 2 });
    expect(periodoDaData("FEEDBACK", "2026-09-15")).toEqual({ anoInicio: 2026, numero: 2 });
  });

  it("lê a chave do período só com os números do tipo", () => {
    expect(chavePeriodo(2026, 2)).toBe("2026-2");
    expect(lerChavePeriodo("EVALUATION", "2026-3")).toEqual({ anoResidencia: 2026, numero: 3 });
    expect(lerChavePeriodo("FEEDBACK", "2026-3")).toBeNull();
    expect(lerChavePeriodo("FEEDBACK", "2026-2")).toEqual({ anoResidencia: 2026, numero: 2 });
    expect(lerChavePeriodo("FEEDBACK", "2026-0")).toBeNull();
    expect(lerChavePeriodo("FEEDBACK", "abc")).toBeNull();
  });
});

describe("fimDoAvisoFeedback", () => {
  it("dura 6 meses", () => {
    expect(MESES_AVISO_FEEDBACK).toBe(6);
    expect(fimDoAvisoFeedback(new Date("2026-12-18T11:00:00Z")).toISOString()).toBe("2027-06-18T11:00:00.000Z");
  });

  it("usa o último dia do mês quando o dia não existe", () => {
    expect(fimDoAvisoFeedback(new Date("2026-08-31T15:00:00Z")).toISOString()).toBe("2027-02-28T15:00:00.000Z");
  });
});
