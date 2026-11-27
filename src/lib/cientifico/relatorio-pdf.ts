import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { NOME_SISTEMA, SUBTITULO, TITULAR } from "@/lib/marca";
import type { Relatorio } from "@/lib/cientifico/relatorio";

// Cores da marca (brand/tokens.css).
const NAVY = rgb(0x17 / 255, 0x32 / 255, 0x4d / 255);
const PETROLEO = rgb(0x22 / 255, 0x6e / 255, 0x7a / 255);
const OURO = rgb(0xc9 / 255, 0xa2 / 255, 0x4a / 255);
const BORDA = rgb(0xe1 / 255, 0xe7 / 255, 0xee / 255);
const MUDO = rgb(0x5b / 255, 0x6b / 255, 0x7b / 255);
const PERIGO = rgb(0xb3 / 255, 0x26 / 255, 0x1e / 255);

const A4: [number, number] = [595.28, 841.89];
const MARGEM = 40;
const TAMANHO = 9;
const ENTRELINHA = 12;

/** O PDF só usa a codificação padrão (WinAnsi): troca o que ela não consegue desenhar. */
function limpar(texto: string): string {
  return texto.replace(/[^\x20-\x7E -ÿ–—‘’“”•]/g, "?");
}

function quebrar(texto: string, fonte: PDFFont, tamanho: number, largura: number): string[] {
  const linhas: string[] = [];
  let atual = "";
  for (const palavra of limpar(texto).split(/\s+/).filter(Boolean)) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (fonte.widthOfTextAtSize(tentativa, tamanho) <= largura) atual = tentativa;
    else {
      if (atual) linhas.push(atual);
      atual = palavra;
    }
  }
  if (atual) linhas.push(atual);
  return linhas.length ? linhas : [""];
}

export async function gerarPdfRelatorio(r: Relatorio, geradoEm: string, logoPng?: Uint8Array): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const titulo = `Relatório da COREME — Científico ${r.ano}`;
  pdf.setTitle(limpar(titulo));
  pdf.setAuthor(TITULAR);
  pdf.setCreator(`${NOME_SISTEMA} — ${SUBTITULO}`);

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = logoPng ? await pdf.embedPng(logoPng) : null;

  const [largura, altura] = A4;
  const util = largura - MARGEM * 2;
  const paginas: PDFPage[] = [];
  let pagina!: PDFPage;
  let y = 0;

  function novaPagina() {
    pagina = pdf.addPage(A4);
    paginas.push(pagina);
    y = altura - MARGEM;
    if (paginas.length === 1) {
      if (logo) pagina.drawImage(logo, { x: MARGEM, y: y - 34, width: 34, height: 34 });
      const x = MARGEM + (logo ? 44 : 0);
      pagina.drawText("ATLAS", { x, y: y - 14, size: 15, font: negrito, color: NAVY });
      pagina.drawLine({ start: { x, y: y - 19 }, end: { x: x + 120, y: y - 19 }, thickness: 0.8, color: OURO });
      pagina.drawText(SUBTITULO, { x, y: y - 30, size: 7, font: regular, color: PETROLEO });
      const g = limpar(`Gerado em ${geradoEm}`);
      pagina.drawText(g, { x: largura - MARGEM - regular.widthOfTextAtSize(g, 7.5), y: y - 14, size: 7.5, font: regular, color: MUDO });
      y -= 52;
      pagina.drawText(limpar(titulo), { x: MARGEM, y: y - 6, size: 14, font: negrito, color: NAVY });
      y -= 26;
    } else {
      pagina.drawText(limpar(titulo), { x: MARGEM, y: y - 8, size: 8, font: negrito, color: MUDO });
      y -= 22;
    }
  }

  function garantir(espaco: number) {
    if (y - espaco < MARGEM + 20) novaPagina();
  }

  function secao(nome: string) {
    garantir(40);
    y -= 8;
    pagina.drawText(limpar(nome), { x: MARGEM, y: y - 10, size: 11, font: negrito, color: NAVY });
    pagina.drawLine({ start: { x: MARGEM, y: y - 15 }, end: { x: MARGEM + util, y: y - 15 }, thickness: 0.6, color: BORDA });
    y -= 24;
  }

  function paragrafo(texto: string, opcoes?: { negrito?: boolean; cor?: ReturnType<typeof rgb>; recuo?: number }) {
    const fonte = opcoes?.negrito ? negrito : regular;
    const recuo = opcoes?.recuo ?? 0;
    for (const linha of quebrar(texto, fonte, TAMANHO, util - recuo)) {
      garantir(ENTRELINHA);
      pagina.drawText(linha, { x: MARGEM + recuo, y: y - TAMANHO, size: TAMANHO, font: fonte, color: opcoes?.cor ?? NAVY });
      y -= ENTRELINHA;
    }
  }

  novaPagina();

  secao("Resumo");
  paragrafo(`Trabalhos ativos: ${r.resumo.ativos}`);
  paragrafo(`Trabalhos com pendência de prazo: ${r.resumo.atrasados}`, { cor: r.resumo.atrasados > 0 ? PERIGO : NAVY });
  paragrafo(`Trabalhos encerrados (ainda ativos no sistema): ${r.resumo.encerrados}`);
  paragrafo(`Produções em ${r.ano} (congressos e publicações): ${r.resumo.producoes}`);
  if (r.ativosPorAno.length > 0) {
    paragrafo(`Ativos por ano do responsável: ${r.ativosPorAno.map((a) => `${a.ano}: ${a.quantidade}`).join("   ")}`, { cor: MUDO });
  }

  secao("Trabalhos ativos por orientador");
  if (r.porOrientador.length === 0) paragrafo("Nenhum trabalho ativo.", { cor: MUDO });
  for (const o of r.porOrientador) {
    garantir(30);
    paragrafo(`${o.nome} — ${o.ativos} ativo${o.ativos === 1 ? "" : "s"}${o.atrasados ? `, ${o.atrasados} com pendência` : ""}`, { negrito: true });
    for (const t of o.trabalhos) paragrafo(`• ${t}`, { recuo: 10, cor: MUDO });
    y -= 4;
  }

  secao("Pendências por residente");
  if (r.pendencias.length === 0) paragrafo("Nenhuma pendência de prazo.", { cor: MUDO });
  for (const p of r.pendencias) {
    garantir(30);
    paragrafo(`${p.residente} (${p.ano})`, { negrito: true });
    for (const item of p.itens) paragrafo(`• ${item}`, { recuo: 10, cor: PERIGO });
    y -= 4;
  }

  secao(`Produção científica em ${r.ano}`);
  if (r.producoes.length === 0) paragrafo("Nenhuma produção registrada no período.", { cor: MUDO });
  for (const p of r.producoes) {
    garantir(40);
    paragrafo(`${p.tipo} · ${p.situacao} · ${p.data}`, { negrito: true });
    paragrafo(p.titulo, { recuo: 10 });
    paragrafo(`${p.local} — Trabalho: ${p.trabalho} — Responsável: ${p.responsavel}`, { recuo: 10, cor: MUDO });
    y -= 4;
  }

  const total = paginas.length;
  paginas.forEach((p, i) => {
    const numero = `© 2026 ${TITULAR} · Página ${i + 1} de ${total}`;
    p.drawText(numero, { x: largura - MARGEM - regular.widthOfTextAtSize(numero, 7.5), y: MARGEM - 14, size: 7.5, font: regular, color: MUDO });
  });

  return pdf.save();
}
