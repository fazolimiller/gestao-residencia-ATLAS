import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { NOME_SISTEMA, SUBTITULO } from "@/lib/marca";

/** Uma linha da escala do mês (um dia). Cada coluna lista os nomes escalados. */
export type LinhaEscalaPdf = {
  /** dd/mm */
  dia: string;
  semana: string;
  feriado?: string;
  /** Fim de semana ou feriado: a linha sai sombreada. */
  naoUtil: boolean;
  /** Quem está de folga de 7h às 13h e de 13h às 19h (a folga do dia inteiro entra nas duas). */
  folga: { manha: string[]; tarde: string[] };
  /** Mesmo tamanho de `colunas` em `DadosEscalaPdf`. Nomes com "*" no fim estão em rascunho. */
  celulas: string[][];
};

export type DadosEscalaPdf = {
  titulo: string;
  /** Nomes das colunas depois de "Dia" (as duas de folga entram na posição `posicaoFolga`). */
  colunas: string[];
  /** Quantas colunas de `colunas` vêm antes das de folga (0 = logo depois de "Dia"). */
  posicaoFolga?: number;
  linhas: LinhaEscalaPdf[];
  geradoEm: string;
  /** Se há itens em rascunho (só a coordenação vê): imprime a legenda do asterisco. */
  temRascunho: boolean;
  /** Logo em PNG (opcional). */
  logoPng?: Uint8Array;
};

// Cores da marca (brand/tokens.css).
const NAVY = rgb(0x17 / 255, 0x32 / 255, 0x4d / 255);
const PETROLEO = rgb(0x22 / 255, 0x6e / 255, 0x7a / 255);
const OURO = rgb(0xc9 / 255, 0xa2 / 255, 0x4a / 255);
const FUNDO = rgb(0xf5 / 255, 0xf7 / 255, 0xfa / 255);
const BORDA = rgb(0xe1 / 255, 0xe7 / 255, 0xee / 255);
const TEXTO = rgb(0x17 / 255, 0x32 / 255, 0x4d / 255);
const MUDO = rgb(0x5b / 255, 0x6b / 255, 0x7b / 255);
const VERDE = rgb(0x27 / 255, 0x6f / 255, 0x50 / 255);

const A4_PAISAGEM: [number, number] = [841.89, 595.28];
const MARGEM = 36;
const TAMANHO = 8;
const ENTRELINHA = 10.5;
const PADDING = 4;
const ALTURA_CABECALHO_TABELA = 18;
const RODAPE = 28;

/** Quebra o texto em linhas que cabem em `largura`. */
function quebrar(textoOriginal: string, fonte: PDFFont, tamanho: number, largura: number): string[] {
  const texto = limpar(textoOriginal);
  const linhas: string[] = [];
  let atual = "";
  for (const palavra of texto.split(/\s+/).filter(Boolean)) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (fonte.widthOfTextAtSize(tentativa, tamanho) <= largura) {
      atual = tentativa;
    } else {
      if (atual) linhas.push(atual);
      atual = palavra;
    }
  }
  if (atual) linhas.push(atual);
  return linhas.length ? linhas : [""];
}

/** O PDF só usa a codificação padrão (WinAnsi): troca o que ela não consegue desenhar. */
function limpar(texto: string): string {
  return texto.replace(/[^\x20-\x7E -ÿ–—‘’“”•]/g, "?");
}

export async function gerarPdfEscala(dados: DadosEscalaPdf): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(limpar(dados.titulo));
  pdf.setAuthor(NOME_SISTEMA);
  pdf.setCreator(`${NOME_SISTEMA} — ${SUBTITULO}`);

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = dados.logoPng ? await pdf.embedPng(dados.logoPng) : null;

  const [largura, altura] = A4_PAISAGEM;
  const util = largura - MARGEM * 2;
  const larguraDia = 62;
  const larguraFolga = 78;
  const larguraResto = (util - larguraDia - larguraFolga * 2) / Math.max(dados.colunas.length, 1);
  // Ordem das colunas depois de "Dia": as de `colunas`, com as duas de folga na posição pedida.
  const antesDaFolga = Math.min(Math.max(dados.posicaoFolga ?? 0, 0), dados.colunas.length);
  const ordem: ("manha" | "tarde" | number)[] = dados.colunas.map((_, i) => i);
  ordem.splice(antesDaFolga, 0, "manha", "tarde");
  const ehFolga = (o: "manha" | "tarde" | number): o is "manha" | "tarde" => typeof o !== "number";
  const larguras = [larguraDia, ...ordem.map((o) => (ehFolga(o) ? larguraFolga : larguraResto))];
  const cabecalhos = [
    "Dia",
    ...ordem.map((o) => (o === "manha" ? "Folga 7h–13h" : o === "tarde" ? "Folga 13h–19h" : dados.colunas[o])),
  ];

  const paginas: PDFPage[] = [];

  function novaPagina(): { pagina: PDFPage; y: number } {
    const pagina = pdf.addPage(A4_PAISAGEM);
    paginas.push(pagina);
    let y = altura - MARGEM;

    if (paginas.length === 1) {
      if (logo) pagina.drawImage(logo, { x: MARGEM, y: y - 34, width: 34, height: 34 });
      const x = MARGEM + (logo ? 44 : 0);
      pagina.drawText("ATLAS", { x, y: y - 14, size: 15, font: negrito, color: NAVY });
      pagina.drawLine({ start: { x, y: y - 19 }, end: { x: x + 120, y: y - 19 }, thickness: 0.8, color: OURO });
      pagina.drawText(SUBTITULO, { x, y: y - 30, size: 7, font: regular, color: PETROLEO });
      const titulo = limpar(dados.titulo);
      const wt = negrito.widthOfTextAtSize(titulo, 14);
      pagina.drawText(titulo, { x: largura - MARGEM - wt, y: y - 14, size: 14, font: negrito, color: NAVY });
      const gerado = limpar(`Gerado em ${dados.geradoEm}`);
      pagina.drawText(gerado, {
        x: largura - MARGEM - regular.widthOfTextAtSize(gerado, 7.5),
        y: y - 28,
        size: 7.5,
        font: regular,
        color: MUDO,
      });
      y -= 48;
    } else {
      pagina.drawText(limpar(dados.titulo), { x: MARGEM, y: y - 10, size: 9, font: negrito, color: NAVY });
      y -= 22;
    }

    // Cabeçalho da tabela.
    pagina.drawRectangle({ x: MARGEM, y: y - ALTURA_CABECALHO_TABELA, width: util, height: ALTURA_CABECALHO_TABELA, color: NAVY });
    let x = MARGEM;
    cabecalhos.forEach((c, i) => {
      pagina.drawText(limpar(c), { x: x + PADDING, y: y - 12, size: TAMANHO, font: negrito, color: rgb(1, 1, 1) });
      x += larguras[i];
    });
    return { pagina, y: y - ALTURA_CABECALHO_TABELA };
  }

  let { pagina, y } = novaPagina();

  for (const linha of dados.linhas) {
    const cabeDia = quebrar(`${linha.dia} ${linha.semana}`, negrito, TAMANHO, larguras[0] - PADDING * 2);
    const feriado = linha.feriado ? quebrar(linha.feriado, regular, 6.5, larguras[0] - PADDING * 2) : [];
    const colunasTexto = [
      [...cabeDia, ...feriado],
      ...ordem.map((o, j) =>
        (ehFolga(o) ? linha.folga[o] : linha.celulas[o]).flatMap((n) => quebrar(n, regular, TAMANHO, larguras[j + 1] - PADDING * 2)),
      ),
    ];
    const linhasNecessarias = Math.max(...colunasTexto.map((c) => c.length), 1);
    const alturaLinha = linhasNecessarias * ENTRELINHA + PADDING * 2 - 2;

    if (y - alturaLinha < MARGEM + RODAPE) ({ pagina, y } = novaPagina());

    if (linha.naoUtil) pagina.drawRectangle({ x: MARGEM, y: y - alturaLinha, width: util, height: alturaLinha, color: FUNDO });
    pagina.drawLine({ start: { x: MARGEM, y: y - alturaLinha }, end: { x: MARGEM + util, y: y - alturaLinha }, thickness: 0.4, color: BORDA });

    let x = MARGEM;
    colunasTexto.forEach((textos, i) => {
      textos.forEach((t, k) => {
        const ehDia = i === 0;
        const ehFeriado = ehDia && k >= cabeDia.length;
        pagina.drawText(limpar(t), {
          x: x + PADDING,
          y: y - PADDING - TAMANHO - k * ENTRELINHA + (ehFeriado ? 1 : 0),
          size: ehFeriado ? 6.5 : TAMANHO,
          font: ehDia && !ehFeriado ? negrito : regular,
          color: ehFeriado ? MUDO : i > 0 && ehFolga(ordem[i - 1]) ? VERDE : TEXTO,
        });
      });
      x += larguras[i];
    });
    y -= alturaLinha;
  }

  // Rodapé com legenda e numeração.
  const total = paginas.length;
  paginas.forEach((p, i) => {
    const numero = `Página ${i + 1} de ${total}`;
    p.drawText(numero, {
      x: largura - MARGEM - regular.widthOfTextAtSize(numero, 7.5),
      y: MARGEM - 10,
      size: 7.5,
      font: regular,
      color: MUDO,
    });
    const legenda = dados.temRascunho
      ? "* Em rascunho: ainda não publicado (só a coordenação vê). Sombreado: fim de semana ou feriado."
      : "Sombreado: fim de semana ou feriado. Em dia útil a rotina (7h às 19h) é de quem não está escalado; domingo não tem escala.";
    p.drawText(limpar(legenda), { x: MARGEM, y: MARGEM - 10, size: 7.5, font: regular, color: MUDO });
  });

  return pdf.save();
}
