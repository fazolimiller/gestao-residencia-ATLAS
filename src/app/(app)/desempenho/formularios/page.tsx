import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck, MessageSquareHeart, PenLine } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { formatarData } from "@/lib/datas";
import { versoesDoFormulario } from "@/lib/desempenho/consultas";
import { DESCRICAO_TIPO, ROTULO_TIPO, SLUG_TIPO, TIPOS_FORMULARIO } from "@/lib/desempenho/formularios";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";

export const metadata: Metadata = { title: "Formulários" };

const ICONE = { EVALUATION: ClipboardCheck, FEEDBACK: MessageSquareHeart } as const;

export default async function Formularios() {
  await exigirPermissao("desempenho.gerenciar");
  const tipos = await Promise.all(
    TIPOS_FORMULARIO.map(async (tipo) => ({ tipo, ...(await versoesDoFormulario(tipo)) })),
  );

  return (
    <>
      <CabecalhoPagina
        titulo="Formulários"
        descricao="Perguntas da Avaliação (notas de 1 a 10, em seções) e do Feedback (notas de Nunca a Sempre e perguntas abertas). Editar cria um rascunho; ao publicar, ele vira uma nova versão. Cada rodada usa a versão em vigor quando foi aberta, e as respostas antigas não mudam."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        {tipos.map(({ tipo, publicadas, rascunho }) => {
          const Icone = ICONE[tipo];
          const atual = publicadas[0];
          return (
            <section
              key={tipo}
              aria-labelledby={`form-${tipo}`}
              className="flex flex-col rounded-2xl border border-line bg-surface p-6 shadow-card"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-active text-petrol">
                  <Icone size={20} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 id={`form-${tipo}`} className="text-base font-semibold tracking-tight text-navy">
                    {ROTULO_TIPO[tipo]}
                  </h2>
                  <p className="text-xs text-ink-secondary">{DESCRICAO_TIPO[tipo]}</p>
                </div>
              </div>

              {atual ? (
                <div className="mt-4 rounded-xl bg-bg px-4 py-3 text-sm">
                  <p className="font-medium text-navy">
                    Versão {atual.numero} em uso
                    <span className="font-normal text-ink-secondary">
                      {" "}
                      · publicada em {formatarData(atual.publicadaEm!)}
                    </span>
                  </p>
                  <ol className="mt-2 list-decimal pl-5 text-xs text-ink-secondary">
                    {atual.perguntas.map((p) => (
                      <li key={p.titulo}>{p.titulo}</li>
                    ))}
                  </ol>
                  <p className="mt-2 text-xs text-ink-muted">
                    {tipo === "FEEDBACK"
                      ? `${atual.perguntas.filter((p) => p.tipo === "aberta").length} pergunta(s) aberta(s), opcionais.`
                      : atual.permiteComentario
                        ? "Com campo de comentário opcional."
                        : "Sem campo de comentário."}
                  </p>
                </div>
              ) : (
                <p className="mt-4 text-sm text-warning">Nenhuma versão publicada ainda.</p>
              )}

              {rascunho && (
                <p className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-warning/10 px-2.5 py-1 text-xs font-semibold text-warning">
                  Rascunho da versão {rascunho.numero} ainda não publicado
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Link
                  href={`/desempenho/formularios/${SLUG_TIPO[tipo]}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90"
                >
                  <PenLine size={16} aria-hidden="true" />
                  {rascunho ? "Continuar edição" : "Editar"}
                  <span className="sr-only"> {ROTULO_TIPO[tipo]}</span>
                </Link>
              </div>

              {publicadas.length > 1 && (
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer text-ink-secondary hover:text-navy">
                    Versões anteriores ({publicadas.length - 1})
                  </summary>
                  <ul className="mt-2 flex flex-col gap-1">
                    {publicadas.slice(1).map((v) => (
                      <li key={v.id}>
                        <Link
                          href={`/desempenho/formularios/${SLUG_TIPO[tipo]}?versao=${v.numero}`}
                          className="text-petrol-text underline-offset-2 hover:underline"
                        >
                          Versão {v.numero}
                        </Link>
                        <span className="text-xs text-ink-muted"> · publicada em {formatarData(v.publicadaEm!)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
