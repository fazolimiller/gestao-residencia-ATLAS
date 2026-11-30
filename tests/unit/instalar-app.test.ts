import { describe, expect, it } from "vitest";
import { DIAS_DISPENSADO, deveMostrarAviso, plataformaMovel } from "@/lib/instalar-app";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

const DIA = 24 * 60 * 60 * 1000;
const AGORA = Date.UTC(2026, 10, 30);

describe("plataformaMovel", () => {
  it("reconhece iPhone, iPad (iPadOS) e Android", () => {
    expect(plataformaMovel(IPHONE)).toBe("ios");
    expect(plataformaMovel(IPAD, 5)).toBe("ios");
    expect(plataformaMovel(ANDROID)).toBe("android");
  });

  it("computador não é móvel, nem um Mac sem tela de toque", () => {
    expect(plataformaMovel(WINDOWS)).toBeNull();
    expect(plataformaMovel(IPAD, 0)).toBeNull();
  });
});

describe("deveMostrarAviso", () => {
  const base = { plataforma: "android" as const, instalado: false, dispensadoEm: null, agora: AGORA };

  it("mostra no celular quando o app não está instalado nem foi dispensado", () => {
    expect(deveMostrarAviso(base)).toBe(true);
  });

  it("não mostra no computador nem com o app já instalado", () => {
    expect(deveMostrarAviso({ ...base, plataforma: null })).toBe(false);
    expect(deveMostrarAviso({ ...base, instalado: true })).toBe(false);
  });

  it("fica escondido pelo prazo depois de dispensado e volta depois", () => {
    expect(deveMostrarAviso({ ...base, dispensadoEm: String(AGORA - 2 * DIA) })).toBe(false);
    expect(deveMostrarAviso({ ...base, dispensadoEm: String(AGORA - (DIAS_DISPENSADO + 1) * DIA) })).toBe(true);
  });

  it("valor guardado inválido é ignorado", () => {
    expect(deveMostrarAviso({ ...base, dispensadoEm: "abc" })).toBe(true);
  });
});
