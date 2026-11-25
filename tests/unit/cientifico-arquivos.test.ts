import { describe, expect, it } from "vitest";
import {
  TAMANHO_MAXIMO_BYTES,
  extensaoDe,
  formatarTamanho,
  nomeDeArquivoSeguro,
  validarArquivo,
  validarLink,
} from "@/lib/cientifico/arquivos";

describe("arquivos", () => {
  it("aceita pdf, docx, xlsx, pptx e imagens dentro do limite", () => {
    for (const nome of ["a.pdf", "b.DOCX", "c.xlsx", "d.pptx", "e.png", "f.jpg", "g.xls", "h.ppt"]) {
      expect(validarArquivo(nome, 1000).ok).toBe(true);
    }
  });

  it("recusa arquivos com macro", () => {
    for (const nome of ["a.docm", "b.xlsm", "c.pptm"]) {
      const r = validarArquivo(nome, 1000);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro).toMatch(/macros/);
    }
  });

  it("recusa formatos desconhecidos, sem extensão, executáveis e vazios", () => {
    expect(validarArquivo("a.exe", 10).ok).toBe(false);
    expect(validarArquivo("a.html", 10).ok).toBe(false);
    expect(validarArquivo("semextensao", 10).ok).toBe(false);
    expect(validarArquivo("a.pdf", 0).ok).toBe(false);
  });

  it("recusa mais de 20 MB e orienta a usar link", () => {
    expect(validarArquivo("a.pdf", TAMANHO_MAXIMO_BYTES).ok).toBe(true);
    const r = validarArquivo("a.pdf", TAMANHO_MAXIMO_BYTES + 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toMatch(/link/);
  });

  it("extensão e nome seguro", () => {
    expect(extensaoDe("Relatório.Final.PDF")).toBe("pdf");
    expect(extensaoDe("semponto")).toBe("");
    expect(nomeDeArquivoSeguro("../../etc/passwd")).toBe("passwd");
    expect(nomeDeArquivoSeguro('C:\\x\\a"b.pdf')).toBe("a_b.pdf");
    expect(nomeDeArquivoSeguro("   ")).toBe("arquivo");
  });

  it("formata o tamanho", () => {
    expect(formatarTamanho(500)).toBe("500 B");
    expect(formatarTamanho(2048)).toBe("2 KB");
    expect(formatarTamanho(5 * 1024 * 1024)).toBe("5,0 MB");
  });
});

describe("links", () => {
  it("aceita https", () => {
    const r = validarLink("https://drive.google.com/file/d/abc/view");
    expect(r.ok).toBe(true);
  });

  it("recusa http, javascript: e texto solto", () => {
    expect(validarLink("http://exemplo.com/a").ok).toBe(false);
    expect(validarLink("javascript:alert(1)").ok).toBe(false);
    expect(validarLink("drive.google.com/x").ok).toBe(false);
  });
});
