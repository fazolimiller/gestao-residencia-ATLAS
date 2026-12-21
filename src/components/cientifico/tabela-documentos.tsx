"use client";

import { Fragment, useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import { excluirDocumento } from "@/server/documentos-acoes";
import { BotaoAcao } from "@/components/ui/botao-acao";
import type { TipoVisual } from "@/lib/cientifico/arquivos";
import { PainelDoDocumento, type DocumentoTela } from "./documentos";
import { ItemMenu, MenuAcoes } from "@/components/ui/menu-acoes";

const COR_TIPO: Record<TipoVisual, string> = {
  PDF: "bg-danger text-white",
  DOC: "bg-[#2b5797] text-white",
  XLS: "bg-success text-white",
  PPT: "bg-[#a8461f] text-white",
  IMG: "bg-gold text-navy",
  LINK: "bg-petrol text-white",
  ARQ: "bg-navy text-white",
};

export function IconeTipo({ tipo }: { tipo: TipoVisual }) {
  return (
    <span aria-hidden="true" className={`grid h-10 w-9 shrink-0 place-items-center rounded-md text-[9.5px] font-extrabold tracking-wide ${COR_TIPO[tipo]}`}>
      {tipo}
    </span>
  );
}

/**
 * Documentos da Biblioteca em tabela: tipo, título, quem enviou, data e tamanho, com Baixar/Abrir à vista
 * e "Editar ou substituir" e "Apagar" no menu ⋯ (só para quem pode). `locais` mostra a pasta de cada um
 * (na busca e nos recentes das subpastas).
 */
export function TabelaDocumentos({
  docs,
  locais,
  vazio = "Esta pasta ainda não tem documentos.",
}: {
  docs: DocumentoTela[];
  locais?: Record<string, string>;
  vazio?: string;
}) {
  const [editando, setEditando] = useState<string | null>(null);
  if (docs.length === 0) return <p className="px-5 py-6 text-sm text-ink-muted">{vazio}</p>;

  return (
    <div className="overflow-x-auto">
      {/* No celular, só o arquivo e as ações: quem enviou, a data e o tamanho vão para baixo do título. */}
      <table className="w-full border-collapse text-left text-[13px] md:min-w-[42rem]">
        <caption className="sr-only">Documentos</caption>
        <thead className="bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          <tr>
            <th scope="col" className="border-b border-line px-3 py-2.5 font-semibold sm:px-5">Arquivo</th>
            <th scope="col" className="hidden border-b border-line px-4 py-2.5 font-semibold md:table-cell">Enviado por</th>
            <th scope="col" className="hidden border-b border-line px-4 py-2.5 font-semibold md:table-cell">Atualizado</th>
            <th scope="col" className="hidden border-b border-line px-4 py-2.5 font-semibold md:table-cell">Tamanho</th>
            <th scope="col" className="border-b border-line px-3 py-2.5 sm:px-5"><span className="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          {docs.map((d) => (
            <Fragment key={d.id}>
              <tr className="align-middle hover:bg-bg/40 [&>td]:border-b [&>td]:border-line">
                <td className="w-full px-3 py-3 sm:px-5 md:w-auto">
                  <span className="flex min-w-0 items-center gap-3">
                    <IconeTipo tipo={d.tipoVisual} />
                    <span className="min-w-0">
                      {d.tipo === "LINK" && d.url ? (
                        <a
                          href={d.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block break-words text-[13.5px] font-semibold text-navy underline-offset-2 hover:underline"
                        >
                          {d.titulo}
                          <span className="sr-only"> (abre em nova aba)</span>
                        </a>
                      ) : (
                        <span className="block break-words text-[13.5px] font-semibold text-navy">{d.titulo}</span>
                      )}
                      <span className="block break-words text-xs text-ink-muted">
                        {locais?.[d.id] ?? (d.tipo === "LINK" ? "Link externo" : (d.nomeArquivo ?? "Arquivo"))}
                      </span>
                      <span className="block text-xs text-ink-muted md:hidden">
                        {d.responsavel} · {d.atualizado}
                        {d.tamanho ? ` · ${d.tamanho}` : ""}
                      </span>
                      {d.descricao && <span className="mt-0.5 block text-xs text-ink-secondary">{d.descricao}</span>}
                    </span>
                  </span>
                </td>
                <td className="hidden px-4 py-3 text-ink-secondary md:table-cell">{d.responsavel}</td>
                <td className="hidden whitespace-nowrap px-4 py-3 tabular-nums text-ink-secondary md:table-cell">{d.atualizado}</td>
                <td className="hidden whitespace-nowrap px-4 py-3 text-ink-muted md:table-cell">{d.tamanho ?? "—"}</td>
                <td className="whitespace-nowrap px-3 py-3 sm:px-5">
                  <span className="flex items-center justify-end gap-1.5">
                    {d.tipo === "LINK" && d.url ? (
                      <a
                        href={d.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-navy hover:border-ink-muted/40"
                      >
                        <ExternalLink size={14} aria-hidden="true" />
                        <span className="hidden sm:inline">Abrir link</span>
                        <span className="sr-only">
                          <span className="sm:hidden">Abrir link</span> de {d.titulo} (abre em nova aba)
                        </span>
                      </a>
                    ) : (
                      <a
                        href={`/cientifico/documentos/${d.id}/arquivo`}
                        className="inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-navy hover:border-ink-muted/40"
                      >
                        <Download size={14} aria-hidden="true" />
                        <span className="hidden sm:inline">Baixar</span>
                        <span className="sr-only">
                          <span className="sm:hidden">Baixar</span> {d.titulo}
                        </span>
                      </a>
                    )}
                    {(d.podeEditar || d.podeApagar) && (
                      <MenuAcoes rotulo={`Mais ações: ${d.titulo}`}>
                        {d.podeEditar && (
                          <ItemMenu aoEscolher={() => setEditando(editando === d.id ? null : d.id)}>Editar ou substituir</ItemMenu>
                        )}
                        {d.podeApagar && (
                          <BotaoAcao
                            acao={excluirDocumento.bind(null, d.id)}
                            rotulo="Apagar"
                            variante="menu"
                            perigo
                            tituloConfirmacao="Apagar o documento?"
                            confirmacao={`"${d.titulo}" será apagado e não poderá ser recuperado.`}
                          />
                        )}
                      </MenuAcoes>
                    )}
                  </span>
                </td>
              </tr>
              {editando === d.id && (
                <tr>
                  <td colSpan={5} className="border-b border-line px-3 pb-4 sm:px-5">
                    <PainelDoDocumento doc={d} aoFechar={() => setEditando(null)} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
