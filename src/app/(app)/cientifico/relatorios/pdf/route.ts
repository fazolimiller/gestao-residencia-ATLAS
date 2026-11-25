import { readFile } from "node:fs/promises";
import path from "node:path";
import { obterUsuario } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { montarRelatorio } from "@/lib/cientifico/relatorio";
import { gerarPdfRelatorio } from "@/lib/cientifico/relatorio-pdf";
import { hojeDia } from "@/lib/datas";
import { podeFazer } from "@/lib/rbac/permissoes";

export const runtime = "nodejs";

function anoValido(texto: string | null): number {
  const atual = hojeDia().getUTCFullYear();
  const n = Number(texto);
  return Number.isInteger(n) && n >= 2020 && n <= 2100 ? n : atual;
}

/** Relatório da COREME em PDF. Só a coordenação. */
export async function GET(request: Request) {
  const usuario = await obterUsuario();
  if (!usuario) return new Response("Faça login para exportar o relatório.", { status: 401 });
  if (usuario.trocarSenha || !usuario.termoAceito) return new Response("Conclua o primeiro acesso.", { status: 403 });
  if (!podeFazer(usuario.perfil, "cientifico.relatorios")) return new Response("Só a coordenação exporta o relatório.", { status: 403 });

  const ano = anoValido(new URL(request.url).searchParams.get("ano"));
  const relatorio = await montarRelatorio(ano, hojeDia());

  const logoPng = await readFile(path.join(process.cwd(), "public", "marca", "atlas-simbolo-colorido-512.png"));

  const geradoEm = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date());
  const pdf = await gerarPdfRelatorio(relatorio, geradoEm, logoPng);
  await registrarAuditoria({ atorId: usuario.id, acao: "relatorio.cientifico.exportado", entidade: "report", resumo: { ano } });

  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="relatorio-cientifico-${ano}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
