import { describe, expect, it } from "vitest";
import {
  diasDecorridos,
  formatarProtocolo,
  podeVerOcorrencia,
  tempoMedioResposta,
  textoAguardando,
  tomAguardando,
  validarAnexos,
  validarOcorrencia,
} from "@/lib/ocorrencias/regras";

const HOJE = "2026-11-26";
const base = { envolvidoId: "u2", outras: "", data: "2026-11-20", local: "Centro cirúrgico, sala 3", relato: "Atraso de 40 minutos para a passagem do plantão." };

describe("protocolo", () => {
  it("OC-ano-número com três dígitos", () => {
    expect(formatarProtocolo(2026, 14)).toBe("OC-2026-014");
    expect(formatarProtocolo(2026, 1234)).toBe("OC-2026-1234");
  });
});

describe("validação da ocorrência", () => {
  it("aceita e limpa os campos; outras pessoas vazio vira nulo", () => {
    expect(validarOcorrencia({ ...base, local: "  Centro cirúrgico, sala 3 " }, "u1", HOJE)).toEqual({
      ok: { ...base, outras: null, anonima: false },
    });
  });

  it("pessoa envolvida é opcional: vazio vira nulo", () => {
    expect(validarOcorrencia({ ...base, envolvidoId: " " }, "u1", HOJE)).toEqual({
      ok: { ...base, envolvidoId: null, outras: null, anonima: false },
    });
  });

  it("guarda a opção anônima só quando marcada", () => {
    expect(validarOcorrencia({ ...base, anonima: true }, "u1", HOJE)).toHaveProperty("ok.anonima", true);
    expect(validarOcorrencia({ ...base }, "u1", HOJE)).toHaveProperty("ok.anonima", false);
  });

  it("não aceita citar a si mesmo, data futura ou relato curto", () => {
    expect(validarOcorrencia({ ...base, envolvidoId: "u1" }, "u1", HOJE)).toEqual({ erro: "A pessoa envolvida não pode ser você." });
    expect(validarOcorrencia({ ...base, data: "2026-11-27" }, "u1", HOJE)).toEqual({
      erro: "A data do ocorrido não pode ser no futuro.",
    });
    expect(validarOcorrencia({ ...base, data: "2026-02-30" }, "u1", HOJE)).toEqual({ erro: "Informe uma data válida." });
    expect(validarOcorrencia({ ...base, relato: "curto" }, "u1", HOJE)).toEqual({ erro: "Descreva brevemente o ocorrido." });
    expect(validarOcorrencia({ ...base, local: "x" }, "u1", HOJE)).toHaveProperty("erro");
  });
});

describe("anexos", () => {
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

  it("aceita PDF, PNG e JPG conferindo o conteúdo", () => {
    expect(
      validarAnexos([
        { nome: "relato.pdf", tamanho: 1000, inicio: pdf },
        { nome: "foto.PNG", tamanho: 1000, inicio: png },
        { nome: "foto.jpeg", tamanho: 1000, inicio: jpg },
      ]),
    ).toEqual({
      ok: [
        { nome: "relato.pdf", tipo: "application/pdf" },
        { nome: "foto.PNG", tipo: "image/png" },
        { nome: "foto.jpeg", tipo: "image/jpeg" },
      ],
    });
  });

  it("recusa outros formatos, conteúdo trocado, arquivo grande e excesso de anexos", () => {
    expect(validarAnexos([{ nome: "a.docx", tamanho: 10, inicio: pdf }])).toHaveProperty("erro");
    expect(validarAnexos([{ nome: "a.pdf", tamanho: 10, inicio: png }])).toEqual({
      erro: "a.pdf: o conteúdo não corresponde a um PDF.",
    });
    expect(validarAnexos([{ nome: "a.pdf", tamanho: 11 * 1024 * 1024, inicio: pdf }])).toEqual({
      erro: "a.pdf: o arquivo passa de 10 MB.",
    });
    const quatro = Array.from({ length: 4 }, (_, i) => ({ nome: `${i}.pdf`, tamanho: 10, inicio: pdf }));
    expect(validarAnexos(quatro)).toEqual({ erro: "Envie no máximo 3 anexos." });
  });
});

describe("sigilo", () => {
  it("só quem enviou e a coordenação veem; a pessoa envolvida não", () => {
    const oc = { reporterId: "autor" };
    expect(podeVerOcorrencia({ id: "autor", coordenacao: false }, oc)).toBe(true);
    expect(podeVerOcorrencia({ id: "coord", coordenacao: true }, oc)).toBe(true);
    expect(podeVerOcorrencia({ id: "envolvido", coordenacao: false }, oc)).toBe(false);
  });
});

describe("tempo aguardando resposta", () => {
  const d = (iso: string) => new Date(iso);
  it("conta dias inteiros e escolhe o tom pelos limites de exemplo", () => {
    expect(diasDecorridos(d("2026-11-09T10:00:00Z"), d("2026-11-27T09:00:00Z"))).toBe(17);
    expect(diasDecorridos(d("2026-11-27T10:00:00Z"), d("2026-11-27T09:00:00Z"))).toBe(0);
    expect(tomAguardando(6)).toBe("normal");
    expect(tomAguardando(7)).toBe("atencao");
    expect(tomAguardando(15)).toBe("atraso");
    expect(textoAguardando(0)).toBe("hoje");
    expect(textoAguardando(1)).toBe("há 1 dia");
    expect(textoAguardando(18)).toBe("há 18 dias");
  });
  it("tempo médio de resposta", () => {
    expect(tempoMedioResposta([])).toBeNull();
    expect(
      tempoMedioResposta([
        { enviada: d("2026-11-01T00:00:00Z"), respondida: d("2026-11-03T00:00:00Z") },
        { enviada: d("2026-11-10T00:00:00Z"), respondida: d("2026-11-16T00:00:00Z") },
      ]),
    ).toBe(4);
  });
});
