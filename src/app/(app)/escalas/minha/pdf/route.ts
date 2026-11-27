import { readFile } from "node:fs/promises";
import path from "node:path";
import { obterUsuario } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import { gerarPdfEscala } from "@/lib/escala/pdf";
import { normalizarMes } from "@/lib/escala/servico";
import { carregarMinhaEscala, montarPdfIndividual } from "@/lib/escala/minha-servidor";

export const runtime = "nodejs";

/**
 * Exporta em PDF a escala do mês de quem está logado (só residentes, só o que foi publicado).
 * Não recebe o id de ninguém: cada residente só baixa a própria escala.
 */
export async function GET(request: Request) {
  const usuario = await obterUsuario();
  if (!usuario) return new Response("Faça login para exportar a escala.", { status: 401 });
  if (usuario.trocarSenha || !usuario.termoAceito) {
    return new Response("Conclua o primeiro acesso para exportar a escala.", { status: 403 });
  }
  const perfil = await db.residentProfile.findUnique({ where: { userId: usuario.id }, select: { year: true } });
  if (!perfil) return new Response("A escala individual é só para residentes.", { status: 403 });

  const mes = normalizarMes(new URL(request.url).searchParams.get("mes"));
  const entrada = await carregarMinhaEscala(usuario.id, mes, hojeBrasil());
  const geradoEm = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date());
  const logoPng = await readFile(path.join(process.cwd(), "public", "marca", "atlas-simbolo-colorido-512.png"));

  const pdf = await gerarPdfEscala({ ...montarPdfIndividual(entrada, usuario.nome, perfil.year, geradoEm), logoPng });
  await registrarAuditoria({ atorId: usuario.id, acao: "escala.individual_exportada", entidade: "schedule", resumo: { mes } });

  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="minha-escala-${mes}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
