import { armazenamento } from "@/lib/armazenamento";
import { obterUsuario } from "@/lib/auth/sessao";
import { nomeDeArquivoSeguro } from "@/lib/cientifico/arquivos";
import { db } from "@/lib/db";
import { podeFazer } from "@/lib/rbac/permissoes";
import { podeVerTroca } from "@/lib/trocas/regras";

export const runtime = "nodejs";

/**
 * Download de um anexo de pedido de troca: quem pediu, a coordenação e os preceptores.
 * O arquivo nunca é público; passa por aqui depois de conferir a sessão e a permissão.
 */
export async function GET(_: Request, { params }: RouteContext<"/escalas/trocas/anexo/[id]">) {
  const usuario = await obterUsuario();
  if (!usuario) return new Response("Faça login para baixar o anexo.", { status: 401 });
  if (usuario.trocarSenha || !usuario.termoAceito) {
    return new Response("Conclua o primeiro acesso para baixar o anexo.", { status: 403 });
  }

  const { id } = await params;
  const anexo = await db.swapRequestAttachment.findUnique({
    where: { id },
    select: { storageKey: true, fileName: true, mimeType: true, request: { select: { residentId: true } } },
  });
  // Mesmo "não encontrado" para quem não pode ver: não revela que o anexo existe.
  const veTodos = podeFazer(usuario.perfil, "troca.ver");
  const proprio = podeFazer(usuario.perfil, "troca.pedir");
  if (!anexo || (!veTodos && !proprio) || !podeVerTroca({ id: usuario.id, veTodos }, anexo.request)) {
    return new Response("Anexo não encontrado.", { status: 404 });
  }

  let dados: Buffer;
  try {
    dados = await armazenamento().ler(anexo.storageKey);
  } catch {
    return new Response("Não foi possível ler o arquivo. Avise a coordenação.", { status: 502 });
  }
  const nome = nomeDeArquivoSeguro(anexo.fileName);
  return new Response(new Uint8Array(dados), {
    headers: {
      "Content-Type": anexo.mimeType,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
      "Content-Length": String(dados.length),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
