import { readFile } from "node:fs/promises";
import path from "node:path";
import { obterUsuario } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { montarEscalaParaExportar } from "@/lib/escala/exportacao";
import { gerarPdfEscala } from "@/lib/escala/pdf";
import { normalizarMes } from "@/lib/escala/servico";

export const runtime = "nodejs";

/** Exporta a escala do mês em PDF. Disponível para todos os usuários logados (mesma visibilidade da tela). */
export async function GET(request: Request) {
  const usuario = await obterUsuario();
  if (!usuario) return new Response("Faça login para exportar a escala.", { status: 401 });
  if (usuario.trocarSenha || !usuario.termoAceito) {
    return new Response("Conclua o primeiro acesso para exportar a escala.", { status: 403 });
  }

  const mes = normalizarMes(new URL(request.url).searchParams.get("mes"));
  const dados = await montarEscalaParaExportar(mes, usuario);

  let logoPng: Uint8Array | undefined;
  try {
    logoPng = await readFile(path.join(process.cwd(), "public", "marca", "atlas-simbolo-colorido-512.png"));
  } catch {
    logoPng = undefined; // Sem o logo o PDF sai igual, só sem a imagem.
  }

  const pdf = await gerarPdfEscala({ ...dados, logoPng });
  await registrarAuditoria({ atorId: usuario.id, acao: "escala.exportada", entidade: "schedule", resumo: { mes } });

  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="escala-${mes}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
