import { formatarDiaCalendario, formatarData } from "@/lib/datas";
import { formatarTamanho, tipoVisual } from "@/lib/cientifico/arquivos";
import { diaIso } from "@/lib/escala/servico";
import {
  podeApagarDocumento,
  podeEditarDocumento,
  type ContextoDocumento,
  type PapelNoProjeto,
} from "@/lib/cientifico/regras";
import type { Perfil } from "@/lib/rbac/permissoes";
import type { DocumentoTela } from "@/components/cientifico/documentos";

type DocumentoDoBanco = {
  id: string;
  title: string;
  description: string | null;
  storage: "FILE" | "LINK";
  url: string | null;
  fileName: string | null;
  sizeBytes: number | null;
  ownerId: string;
  updatedAt: Date;
  owner: { name: string };
};

/** Converte um documento do banco no formato da tela, já com o que o usuário pode fazer com ele. */
export function paraDocumentoTela(
  d: DocumentoDoBanco,
  usuario: { id: string; perfil: Perfil },
  contexto: ContextoDocumento,
  papel: PapelNoProjeto | null,
): DocumentoTela {
  return {
    id: d.id,
    titulo: d.title,
    descricao: d.description,
    tipo: d.storage,
    url: d.url,
    nomeArquivo: d.fileName,
    tamanho: d.sizeBytes ? formatarTamanho(d.sizeBytes) : null,
    responsavel: d.owner.name,
    atualizado: formatarData(d.updatedAt),
    tipoVisual: tipoVisual(d.storage, d.fileName),
    podeEditar: podeEditarDocumento({ perfil: usuario.perfil, contexto, papelNoProjeto: papel }),
    podeApagar: podeApagarDocumento({
      perfil: usuario.perfil,
      usuarioId: usuario.id,
      donoId: d.ownerId,
      contexto,
      papelNoProjeto: papel,
    }),
  };
}

export function diaBr(d: Date | null): string | null {
  return d ? formatarDiaCalendario(d) : null;
}

export function diaIsoOuVazio(d: Date | null): string {
  return d ? diaIso(d) : "";
}
