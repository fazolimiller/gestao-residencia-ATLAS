import { readFile } from "node:fs/promises";
import path from "node:path";
import { obterUsuario } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import { listarResidentes } from "@/lib/escala/consultas";
import { corDoServico } from "@/lib/escala/cores";
import { gerarPdfRodizio, type PeriodoRodizioPdf } from "@/lib/escala/pdf-rodizio";
import { diaIso, paraDate } from "@/lib/escala/servico";
import { nomeParaPdf } from "@/lib/nome-curto";

export const runtime = "nodejs";

/** Exporta o quadro de rodízio do ano em PDF. Mesma visibilidade da tela: todos os logados, menos o egresso. */
export async function GET(request: Request) {
  const usuario = await obterUsuario();
  if (!usuario) return new Response("Faça login para exportar o quadro de rodízio.", { status: 401 });
  if (usuario.trocarSenha || !usuario.termoAceito) {
    return new Response("Conclua o primeiro acesso para exportar o quadro de rodízio.", { status: 403 });
  }
  if (usuario.perfil === "GRADUATE") return new Response("Sem acesso ao quadro de rodízio.", { status: 403 });

  const hoje = hojeBrasil();
  const anoAtual = Number(hoje.slice(0, 4));
  const pedido = Number(new URL(request.url).searchParams.get("ano"));
  const ano = Number.isInteger(pedido) && pedido >= 2020 && pedido <= 2100 ? pedido : anoAtual;

  const [residentes, periodosDb] = await Promise.all([
    listarResidentes(),
    db.rotation.findMany({
      where: { startDate: { lte: paraDate(`${ano}-12-31`) }, endDate: { gte: paraDate(`${ano}-01-01`) } },
      orderBy: { startDate: "asc" },
      select: {
        residentId: true,
        type: true,
        startDate: true,
        endDate: true,
        site: { select: { id: true, name: true, kind: true, color: true } },
      },
    }),
  ]);

  const periodosPor = new Map<string, PeriodoRodizioPdf[]>();
  for (const p of periodosDb) {
    const lista = periodosPor.get(p.residentId) ?? [];
    lista.push({
      inicio: diaIso(p.startDate),
      fim: diaIso(p.endDate),
      rotulo: p.type === "VACATION" || !p.site ? "Férias" : p.site.name,
      cor: p.type === "VACATION" || !p.site ? "ferias" : corDoServico(p.site.color, p.site.kind),
    });
    periodosPor.set(p.residentId, lista);
  }
  const servicos = [...new Map(periodosDb.flatMap((p) => (p.type === "STAGE" && p.site ? [[p.site.id, p.site] as const] : []))).values()].sort(
    (a, b) => a.name.localeCompare(b.name, "pt-BR"),
  );

  const pdf = await gerarPdfRodizio({
    ano,
    hoje,
    geradoEm: new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date()),
    residentes: residentes.map((r) => ({ nome: nomeParaPdf(r.nome), ano: r.ano, periodos: periodosPor.get(r.id) ?? [] })),
    legenda: servicos.map((s) => ({ rotulo: s.kind === "EXTERNAL" ? `${s.name} (externo)` : s.name, cor: corDoServico(s.color, s.kind) })),
    logoPng: await readFile(path.join(process.cwd(), "public", "marca", "atlas-simbolo-colorido-512.png")),
  });
  await registrarAuditoria({ atorId: usuario.id, acao: "rodizio.exportado", entidade: "rotation", resumo: { ano } });

  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="rodizio-${ano}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
