import { armazenamento } from "@/lib/armazenamento";
import { obterUsuario } from "@/lib/auth/sessao";
import { TIPOS_ACEITOS, extensaoDe, nomeDeArquivoSeguro } from "@/lib/cientifico/arquivos";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/**
 * Download de um documento. Todos os usuários logados baixam qualquer documento do Científico;
 * o arquivo nunca é público: passa por aqui, depois de conferir a sessão. Documentos em forma de link redirecionam.
 */
export async function GET(_: Request, { params }: RouteContext<"/cientifico/documentos/[id]/arquivo">) {
  const usuario = await obterUsuario();
  if (!usuario) return new Response("Faça login para baixar o documento.", { status: 401 });
  if (usuario.trocarSenha || !usuario.termoAceito) {
    return new Response("Conclua o primeiro acesso para baixar o documento.", { status: 403 });
  }

  const { id } = await params;
  const doc = await db.document.findUnique({
    where: { id },
    select: {
      storage: true,
      storageKey: true,
      fileName: true,
      url: true,
      projectId: true,
      production: { select: { projectId: true } },
    },
  });
  if (!doc) return new Response("Documento não encontrado.", { status: 404 });

  // Egresso: só arquivos dos trabalhos de que participou (sem a Biblioteca).
  if (usuario.perfil === "GRADUATE") {
    const projetoId = doc.projectId ?? doc.production?.projectId;
    const participa =
      projetoId && (await db.projectMember.count({ where: { projectId: projetoId, userId: usuario.id } })) > 0;
    if (!participa) return new Response("Documento não encontrado.", { status: 404 });
  }

  if (doc.storage === "LINK" && doc.url) {
    return new Response(null, { status: 302, headers: { Location: doc.url, "Cache-Control": "private, no-store" } });
  }
  if (!doc.storageKey) return new Response("Documento sem arquivo.", { status: 404 });

  let dados: Buffer;
  try {
    dados = await armazenamento().ler(doc.storageKey);
  } catch {
    return new Response("Não foi possível ler o arquivo. Avise a coordenação.", { status: 502 });
  }

  const nome = nomeDeArquivoSeguro(doc.fileName ?? "arquivo");
  const tipo = TIPOS_ACEITOS[extensaoDe(nome)] ?? "application/octet-stream";
  return new Response(new Uint8Array(dados), {
    headers: {
      "Content-Type": tipo,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
      "Content-Length": String(dados.length),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
