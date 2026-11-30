import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { formatarDuracao } from "@/lib/desempenho/faltas";
import { carregarQuadro, contarPendentesFaltas } from "@/lib/desempenho/faltas-consultas";
import type { AnoResidente } from "@/lib/virada-ano";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { FaixaNumeros } from "@/components/ui/faixa-numeros";
import { Segmentado } from "@/components/ui/segmentado";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { AbasFaltas, BASE_FALTAS, BotaoRegistrar } from "@/components/desempenho/faltas";

export const metadata: Metadata = { title: "Faltas e Atrasos" };

const ANOS: AnoResidente[] = ["R1", "R2", "R3"];

/** Histórico: um quadro com todos os residentes ativos e os totais que contam (aceitos e injustificados). */
export default async function FaltasEAtrasos({ searchParams }: PageProps<"/desempenho/faltas-atrasos">) {
  const usuario = await exigirPermissao("faltas.registrar");
  const coordenacao = podeFazer(usuario.perfil, "faltas.apreciar");
  const { ano: anoParam } = await searchParams;
  const ano = ANOS.find((a) => a === anoParam);

  const [linhas, pendentes] = await Promise.all([carregarQuadro(ano), coordenacao ? contarPendentesFaltas() : Promise.resolve(0)]);
  const soma = linhas.reduce(
    (s, l) => ({ faltas: s.faltas + l.totais.faltas, atrasos: s.atrasos + l.totais.atrasos, minutos: s.minutos + l.totais.minutosAtraso }),
    { faltas: 0, atrasos: 0, minutos: 0 },
  );
  const sufixo = ano ? `?ano=${ano}` : "";

  return (
    <>
      <CabecalhoPagina
        titulo="Faltas e Atrasos"
        descricao="Registro de faltas e atrasos dos residentes. Os registros dos preceptores passam pela apreciação da coordenação; só os injustificados entram na contagem."
        acoes={<BotaoRegistrar />}
      />
      <AbasFaltas atual="historico" coordenacao={coordenacao} pendentes={pendentes} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmentado
          rotulo="Filtrar pelo ano da residência"
          opcoes={[
            { chave: "todos", href: BASE_FALTAS, rotulo: "Todos os anos", ativo: !ano },
            ...ANOS.map((a) => ({ chave: a, href: `${BASE_FALTAS}?ano=${a}`, rotulo: `Como ${a}`, ativo: ano === a })),
          ]}
        />
        <p className="text-xs text-ink-muted">
          {ano ? `Só o que aconteceu enquanto cada residente era ${ano}.` : "Toda a residência de cada um."}
        </p>
      </div>

      <FaixaNumeros
        colunas={3}
        itens={[
          { rotulo: "faltas injustificadas", valor: soma.faltas, tom: soma.faltas ? "perigo" : "normal" },
          { rotulo: "atrasos injustificados", valor: soma.atrasos, tom: soma.atrasos ? "atencao" : "normal" },
          { rotulo: "tempo total de atraso", valor: formatarDuracao(soma.minutos) },
        ]}
      />

      {linhas.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-ink-muted">Nenhum residente ativo.</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] border-collapse text-left text-[13px]">
              <caption className="sr-only">
                Faltas e atrasos injustificados por residente{ano ? `, no período como ${ano}` : ""}
              </caption>
              <thead className="bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th scope="col" className="border-b border-line px-5 py-2.5 font-semibold">Residente</th>
                  <th scope="col" className="border-b border-line px-5 py-2.5 text-right font-semibold">Faltas</th>
                  <th scope="col" className="border-b border-line px-5 py-2.5 text-right font-semibold">Atrasos</th>
                  <th scope="col" className="border-b border-line px-5 py-2.5 text-right font-semibold">Total atrasado</th>
                  <th scope="col" className="relative w-10 border-b border-line px-3 py-2.5">
                    <span className="sr-only">Detalhes</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => {
                  const { faltas, atrasos, minutosAtraso } = l.totais;
                  return (
                    <tr key={l.id} className="relative align-middle hover:bg-bg/40 [&>*]:border-b [&>*]:border-line [&:last-child>*]:border-0">
                      <th scope="row" className="px-5 py-3 font-normal">
                        <Link
                          href={`${BASE_FALTAS}/residente/${l.id}${sufixo}`}
                          className="inline-flex items-center gap-2 font-medium text-navy after:absolute after:inset-0 hover:underline"
                        >
                          <EtiquetaAno ano={l.ano} />
                          {l.nome}
                        </Link>
                      </th>
                      <td className={`px-5 py-3 text-right tabular-nums ${faltas ? "font-semibold text-danger" : "text-ink-muted"}`}>{faltas}</td>
                      <td className={`px-5 py-3 text-right tabular-nums ${atrasos ? "font-semibold text-warning" : "text-ink-muted"}`}>{atrasos}</td>
                      <td className={`whitespace-nowrap px-5 py-3 text-right tabular-nums ${minutosAtraso ? "font-semibold text-ink" : "text-ink-muted"}`}>
                        {minutosAtraso ? formatarDuracao(minutosAtraso) : "—"}
                      </td>
                      <td className="px-3 py-3 text-ink-muted">
                        <ChevronRight size={16} aria-hidden="true" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="mt-3 text-xs text-ink-muted">
        A etiqueta mostra o ano atual de cada residente. Egressos não aparecem. Abra um residente para ver cada registro, inclusive os justificados.
      </p>
    </>
  );
}
