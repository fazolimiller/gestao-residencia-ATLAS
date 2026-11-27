"use client";

import { Fragment, useState } from "react";
import { Download, ExternalLink, MoreHorizontal } from "lucide-react";
import { excluirDocumento } from "@/server/documentos-acoes";
import { BotaoAcao } from "@/components/ui/botao-acao";
import type { TipoVisual } from "@/lib/cientifico/arquivos";
import { PainelDoDocumento, type DocumentoTela } from "./documentos";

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
      <table className="w-full min-w-[42rem] border-collapse text-left text-[13px]">
        <caption className="sr-only">Documentos</caption>
        <thead className="bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          <tr>
            <th scope="col" className="border-b border-line px-5 py-2.5 font-semibold">Arquivo</th>
            <th scope="col" className="border-b border-line px-4 py-2.5 font-semibold">Enviado por</th>
            <th scope="col" className="border-b border-line px-4 py-2.5 font-semibold">Atualizado</th>
            <th scope="col" className="border-b border-line px-4 py-2.5 font-semibold">Tamanho</th>
            <th scope="col" className="border-b border-line px-5 py-2.5"><span className="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody>
          {docs.map((d) => (
            <Fragment key={d.id}>
              <tr className="align-middle hover:bg-bg/40 [&>td]:border-b [&>td]:border-line">
                <td className="px-5 py-3">
                  <span className="flex min-w-0 items-center gap-3">
                    <IconeTipo tipo={d.tipoVisual} />
                    <span className="min-w-0">
                      <span className="block break-words text-[13.5px] font-semibold text-navy">{d.titulo}</span>
                      <span className="block text-xs text-ink-muted">
                        {locais?.[d.id] ?? (d.tipo === "LINK" ? "Link externo" : (d.nomeArquivo ?? "Arquivo"))}
                      </span>
                      {d.descricao && <span className="mt-0.5 block text-xs text-ink-secondary">{d.descricao}</span>}
                    </span>
                  </span>
                </td>
                <td className="px-4 py-3 text-ink-secondary">{d.responsavel}</td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums text-ink-secondary">{d.atualizado}</td>
                <td className="whitespace-nowrap px-4 py-3 text-ink-muted">{d.tamanho ?? "—"}</td>
                <td className="whitespace-nowrap px-5 py-3">
                  <span className="flex items-center justify-end gap-1.5">
                    {d.tipo === "LINK" && d.url ? (
                      <a
                        href={d.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-navy hover:border-ink-muted/40"
                      >
                        <ExternalLink size={14} aria-hidden="true" />
                        Abrir link
                        <span className="sr-only"> de {d.titulo} (abre em nova aba)</span>
                      </a>
                    ) : (
                      <a
                        href={`/cientifico/documentos/${d.id}/arquivo`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-navy hover:border-ink-muted/40"
                      >
                        <Download size={14} aria-hidden="true" />
                        Baixar
                        <span className="sr-only"> {d.titulo}</span>
                      </a>
                    )}
                    {(d.podeEditar || d.podeApagar) && (
                      <details className="relative [&[open]>summary]:bg-bg">
                        <summary
                          aria-label={`Mais ações: ${d.titulo}`}
                          className="grid h-8 w-8 cursor-pointer list-none place-items-center rounded-lg text-ink-muted hover:bg-bg [&::-webkit-details-marker]:hidden"
                        >
                          <MoreHorizontal size={18} aria-hidden="true" />
                        </summary>
                        <div className="absolute right-0 top-[calc(100%+4px)] z-20 flex min-w-48 flex-col items-stretch rounded-xl border border-line bg-surface p-1.5 shadow-flutuante">
                          {d.podeEditar && (
                            <button
                              type="button"
                              onClick={(e) => {
                                setEditando(editando === d.id ? null : d.id);
                                (e.currentTarget.closest("details") as HTMLDetailsElement).open = false;
                              }}
                              className="rounded-lg px-2.5 py-2 text-left text-[13px] text-ink hover:bg-bg"
                            >
                              Editar ou substituir
                            </button>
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
                        </div>
                      </details>
                    )}
                  </span>
                </td>
              </tr>
              {editando === d.id && (
                <tr>
                  <td colSpan={5} className="border-b border-line px-5 pb-4">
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
