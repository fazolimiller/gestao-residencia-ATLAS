import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { NOME_SISTEMA, SUBTITULO } from "@/lib/marca";
import type { CorServico } from "@/lib/escala/cores";
import { rotuloQueCabe } from "@/lib/escala/rotulo-barra";

/** Cor de uma barra: a de um serviço ou a das férias. */
export type CorBarra = CorServico | "ferias";

export type PeriodoRodizioPdf = { inicio: string; fim: string; rotulo: string; cor: CorBarra };

export type DadosRodizioPdf = {
  /** Ano em que começa o ciclo (o quadro vai de 01/03 desse ano a 28 ou 29/02 do seguinte). */
  ano: number;
  geradoEm: string;
  /** Na ordem em que saem (já agrupados por ano de residência). */
  residentes: { nome: string; ano: string; periodos: PeriodoRodizioPdf[] }[];
  /** Serviços que aparecem no ano, com a cor de cada um (as férias entram sozinhas). */
  legenda: { rotulo: string; cor: CorBarra }[];
  /** aaaa-mm-dd: desenha a linha de hoje quando cai no ano. */
  hoje?: string;
  logoPng?: Uint8Array;
};

const hex = (h: string) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);

// Cores da marca (brand/tokens.css).
const NAVY = hex("17324d");
const PETROLEO = hex("226e7a");
const OURO = hex("c9a24a");
const FUNDO = hex("f5f7fa");
const BORDA = hex("e1e7ee");
const MUDO = hex("5b6b7b");
const SECUNDARIO = hex("3c4f63");
const PERIGO = hex("b3261e");
const BRANCO = rgb(1, 1, 1);

/**
 * As mesmas cores do quadro na tela (`src/lib/escala/cores.ts`): fundo, texto e, nas versões claras,
 * o filete à esquerda. Os tons claros são as cores da marca já misturadas com o branco.
 */
const CORES_PDF: Record<CorBarra, { fundo: RGB; texto: RGB; filete?: RGB }> = {
  "petroleo-claro": { fundo: hex("e6f2f3"), texto: PETROLEO, filete: hex("287c89") },
  petroleo: { fundo: hex("287c89"), texto: BRANCO },
  "marinho-claro": { fundo: hex("e8ebed"), texto: NAVY, filete: NAVY },
  marinho: { fundo: NAVY, texto: BRANCO },
  "turquesa-claro": { fundo: hex("e4f2f2"), texto: NAVY, filete: hex("48a6a6") },
  turquesa: { fundo: hex("48a6a6"), texto: NAVY },
  "verde-claro": { fundo: hex("e9f1ee"), texto: hex("276f50"), filete: hex("276f50") },
  verde: { fundo: hex("276f50"), texto: BRANCO },
  "ardosia-claro": { fundo: hex("eff0f2"), texto: SECUNDARIO, filete: MUDO },
  ardosia: { fundo: MUDO, texto: BRANCO },
  ferias: { fundo: hex("f4ecdb"), texto: NAVY, filete: OURO },
};

/** Ano da residência: de março a fevereiro. */
const MESES = ["mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez", "jan", "fev"];
const A4_PAISAGEM: [number, number] = [841.89, 595.28];
const MARGEM = 36;
const LARGURA_NOME = 150;
const ALTURA_CABECALHO = 18;
const ALTURA_GRUPO = 14;
const ALTURA_BARRA = 13;
const ESPACO = 3;
const RODAPE = 40;

/** O PDF só usa a codificação padrão (WinAnsi): troca o que ela não consegue desenhar. */
function limpar(texto: string): string {
  return texto.replace(/[^\x20-\x7E -ÿ–—‘’“”•]/g, "?");
}

/** Corta o texto com reticências para caber em `largura` (vazio se nem a primeira letra couber). */
function caber(texto: string, fonte: PDFFont, tamanho: number, largura: number): string {
  const t = limpar(texto);
  if (fonte.widthOfTextAtSize(t, tamanho) <= largura) return t;
  for (let n = t.length - 1; n > 0; n--) {
    const curto = `${t.slice(0, n).trimEnd()}…`;
    if (fonte.widthOfTextAtSize(curto, tamanho) <= largura) return curto;
  }
  return "";
}

/** Dias desde 1º de março do ciclo (0 = 1º/mar). */
function diaDoAno(iso: string, ano: number): number {
  return Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(ano, 2, 1)) / 86_400_000);
}

/** Primeiro dia (aaaa-mm-dd) da coluna `i` do quadro do ciclo `ano`. */
function primeiroDiaDaColuna(ano: number, i: number): string {
  return `${ano + (i >= 10 ? 1 : 0)}-${String(((i + 2) % 12) + 1).padStart(2, "0")}-01`;
}

/** Põe períodos que se cruzam em faixas diferentes da mesma linha, como no quadro da tela. */
export function faixasDoResidente(periodos: PeriodoRodizioPdf[]): { periodo: PeriodoRodizioPdf; faixa: number }[] {
  const fimDaFaixa: string[] = [];
  return [...periodos]
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
    .map((periodo) => {
      let faixa = fimDaFaixa.findIndex((fim) => fim < periodo.inicio);
      if (faixa === -1) faixa = fimDaFaixa.length;
      fimDaFaixa[faixa] = periodo.fim;
      return { periodo, faixa };
    });
}

/** Quadro de rodízio do ano da residência em PDF (A4 paisagem, março a fevereiro): uma linha por residente, uma coluna por mês. */
export async function gerarPdfRodizio(dados: DadosRodizioPdf): Promise<Uint8Array> {
  const { ano } = dados;
  const titulo = `Quadro de rodízio ${ano}/${String(ano + 1).slice(2)}`;
  const hojeNoCiclo = !!dados.hoje && dados.hoje >= `${ano}-03-01` && dados.hoje < `${ano + 1}-03-01`;
  const pdf = await PDFDocument.create();
  pdf.setTitle(titulo);
  pdf.setAuthor(NOME_SISTEMA);
  pdf.setCreator(`${NOME_SISTEMA} — ${SUBTITULO}`);

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = dados.logoPng ? await pdf.embedPng(dados.logoPng) : null;

  const [largura, altura] = A4_PAISAGEM;
  const util = largura - MARGEM * 2;
  const x0 = MARGEM + LARGURA_NOME;
  const larguraAno = util - LARGURA_NOME;
  const diasNoAno = diaDoAno(`${ano + 1}-03-01`, ano);
  const xDoDia = (d: number) => x0 + (Math.min(Math.max(d, 0), diasNoAno) / diasNoAno) * larguraAno;
  const inicioDoMes = MESES.map((_, m) => diaDoAno(primeiroDiaDaColuna(ano, m), ano));

  const paginas: { pagina: PDFPage; topoTabela: number }[] = [];

  function novaPagina(): { pagina: PDFPage; y: number } {
    const pagina = pdf.addPage(A4_PAISAGEM);
    let y = altura - MARGEM;
    if (paginas.length === 0) {
      if (logo) pagina.drawImage(logo, { x: MARGEM, y: y - 34, width: 34, height: 34 });
      const x = MARGEM + (logo ? 44 : 0);
      pagina.drawText("ATLAS", { x, y: y - 14, size: 15, font: negrito, color: NAVY });
      pagina.drawLine({ start: { x, y: y - 19 }, end: { x: x + 120, y: y - 19 }, thickness: 0.8, color: OURO });
      pagina.drawText(SUBTITULO, { x, y: y - 30, size: 7, font: regular, color: PETROLEO });
      pagina.drawText(titulo, { x: largura - MARGEM - negrito.widthOfTextAtSize(titulo, 14), y: y - 14, size: 14, font: negrito, color: NAVY });
      const gerado = limpar(`Gerado em ${dados.geradoEm}`);
      pagina.drawText(gerado, { x: largura - MARGEM - regular.widthOfTextAtSize(gerado, 7.5), y: y - 28, size: 7.5, font: regular, color: MUDO });
      y -= 48;
    } else {
      pagina.drawText(titulo, { x: MARGEM, y: y - 10, size: 9, font: negrito, color: NAVY });
      y -= 22;
    }

    // Cabeçalho: "Residente" e os meses.
    pagina.drawRectangle({ x: MARGEM, y: y - ALTURA_CABECALHO, width: util, height: ALTURA_CABECALHO, color: NAVY });
    pagina.drawText("Residente", { x: MARGEM + 4, y: y - 12, size: 8, font: negrito, color: BRANCO });
    MESES.forEach((m, i) => {
      const xi = xDoDia(inicioDoMes[i]);
      const xf = i < 11 ? xDoDia(inicioDoMes[i + 1]) : x0 + larguraAno;
      pagina.drawText(m, { x: (xi + xf) / 2 - negrito.widthOfTextAtSize(m, 8) / 2, y: y - 12, size: 8, font: negrito, color: BRANCO });
    });
    paginas.push({ pagina, topoTabela: y - ALTURA_CABECALHO });
    return { pagina, y: y - ALTURA_CABECALHO };
  }

  /** Linhas verticais dos meses e linha de hoje, do topo da tabela até `fim`. */
  function grade(pagina: PDFPage, topo: number, fim: number) {
    for (let i = 1; i < 12; i++) {
      const x = xDoDia(inicioDoMes[i]);
      pagina.drawLine({ start: { x, y: topo }, end: { x, y: fim }, thickness: 0.4, color: BORDA });
    }
    pagina.drawLine({ start: { x: x0, y: topo }, end: { x: x0, y: fim }, thickness: 0.6, color: BORDA });
    if (dados.hoje && hojeNoCiclo) {
      const x = xDoDia(diaDoAno(dados.hoje, ano) + 0.5);
      pagina.drawLine({ start: { x, y: topo }, end: { x, y: fim }, thickness: 0.9, color: PERIGO });
    }
  }

  let { pagina, y } = novaPagina();
  let grupoAtual = "";

  const fecharPagina = () => grade(pagina, paginas.at(-1)!.topoTabela, y);

  for (const r of dados.residentes) {
    const faixas = faixasDoResidente(r.periodos);
    const qtdFaixas = Math.max(1, ...faixas.map((f) => f.faixa + 1));
    const alturaLinha = qtdFaixas * (ALTURA_BARRA + ESPACO) + ESPACO + 2;
    const precisaGrupo = r.ano !== grupoAtual;
    const alturaTotal = alturaLinha + (precisaGrupo ? ALTURA_GRUPO : 0);

    if (y - alturaTotal < MARGEM + RODAPE) {
      fecharPagina();
      ({ pagina, y } = novaPagina());
      grupoAtual = "";
    }

    if (r.ano !== grupoAtual) {
      grupoAtual = r.ano;
      pagina.drawRectangle({ x: MARGEM, y: y - ALTURA_GRUPO, width: util, height: ALTURA_GRUPO, color: FUNDO });
      pagina.drawText(limpar(r.ano), { x: MARGEM + 4, y: y - 10, size: 7.5, font: negrito, color: SECUNDARIO });
      y -= ALTURA_GRUPO;
    }

    pagina.drawText(caber(r.nome, regular, 8.5, LARGURA_NOME - 10), { x: MARGEM + 4, y: y - ESPACO - 10, size: 8.5, font: regular, color: NAVY });

    for (const { periodo, faixa } of faixas) {
      const xi = xDoDia(diaDoAno(periodo.inicio, ano));
      const xf = xDoDia(diaDoAno(periodo.fim, ano) + 1);
      if (xf <= xi) continue;
      const yb = y - ESPACO - (faixa + 1) * ALTURA_BARRA - faixa * ESPACO;
      const cor = CORES_PDF[periodo.cor];
      const larguraBarra = Math.max(xf - xi - 1, 1);
      pagina.drawRectangle({ x: xi + 0.5, y: yb, width: larguraBarra, height: ALTURA_BARRA, color: cor.fundo });
      if (cor.filete) pagina.drawRectangle({ x: xi + 0.5, y: yb, width: Math.min(2, larguraBarra), height: ALTURA_BARRA, color: cor.filete });
      // Nome inteiro se couber; senão a sigla (como na tela), nunca "F…".
      const texto = rotuloQueCabe(limpar(periodo.rotulo), larguraBarra - 7, (t) => regular.widthOfTextAtSize(limpar(t), 7));
      if (texto) pagina.drawText(texto, { x: xi + 4.5, y: yb + 4, size: 7, font: regular, color: cor.texto });
    }

    y -= alturaLinha;
    pagina.drawLine({ start: { x: MARGEM, y }, end: { x: MARGEM + util, y }, thickness: 0.4, color: BORDA });
  }
  if (dados.residentes.length === 0) {
    pagina.drawText("Nenhum residente neste ano da residência.", { x: MARGEM + 4, y: y - 14, size: 8.5, font: regular, color: MUDO });
    y -= 20;
  }
  fecharPagina();

  // Rodapé: legenda das cores e numeração.
  const legenda = [...dados.legenda, { rotulo: "Férias", cor: "ferias" as const }];
  paginas.forEach(({ pagina: p }, i) => {
    let x = MARGEM;
    let yl = MARGEM + 14;
    for (const item of legenda) {
      const rotulo = limpar(item.rotulo);
      const w = 16 + 4 + regular.widthOfTextAtSize(rotulo, 7) + 12;
      if (x + w > largura - MARGEM - 80) {
        x = MARGEM;
        yl -= 11;
      }
      const cor = CORES_PDF[item.cor];
      p.drawRectangle({ x, y: yl - 1, width: 16, height: 7, color: cor.fundo });
      if (cor.filete) p.drawRectangle({ x, y: yl - 1, width: 2, height: 7, color: cor.filete });
      p.drawText(rotulo, { x: x + 20, y: yl, size: 7, font: regular, color: SECUNDARIO });
      x += w;
    }
    const numero = `Página ${i + 1} de ${paginas.length}`;
    p.drawText(numero, { x: largura - MARGEM - regular.widthOfTextAtSize(numero, 7.5), y: MARGEM - 10, size: 7.5, font: regular, color: MUDO });
    if (hojeNoCiclo) {
      p.drawLine({ start: { x: MARGEM, y: MARGEM - 7 }, end: { x: MARGEM, y: MARGEM - 1 }, thickness: 0.9, color: PERIGO });
      p.drawText("Hoje", { x: MARGEM + 4, y: MARGEM - 9, size: 7, font: regular, color: MUDO });
    }
  });

  return pdf.save();
}
