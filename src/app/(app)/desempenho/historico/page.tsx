import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PenLine } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { lancamentosDoResidente, obterParametros } from "@/lib/desempenho/consultas";
import { ANOS_RESIDENTE, montarHistorico, type AnoResidente } from "@/lib/desempenho/notas";
import { podeFazer } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { HistoricoNotas } from "@/components/desempenho/historico";

export const metadata: Metadata = { title: "Histórico" };

function lerAba(valor: unknown): AnoResidente | null {
  return ANOS_RESIDENTE.find((a) => a === valor) ?? null;
}

/** Aba inicial: a do ano mais recente com notas; sem notas, a do ano atual do residente. */
function abaInicial(abas: ReturnType<typeof montarHistorico>, anoAtual: AnoResidente): AnoResidente {
  const comNotas = abas.filter((a) => a.anoResidencia !== null);
  return comNotas.length ? comNotas[comNotas.length - 1].anoResidente : anoAtual;
}

export default async function Historico({ searchParams }: PageProps<"/desempenho/historico">) {
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "desempenho.gerenciar");
  if (!coordenacao && !podeFazer(usuario.perfil, "desempenho.historico_proprio")) redirect("/?acesso=negado");

  const filtros = await searchParams;
  const parametros = await obterParametros();

  // Residente: sempre o próprio histórico (o parâmetro "residente" da URL é ignorado).
  if (!coordenacao) {
    const perfil = await db.residentProfile.findUnique({ where: { userId: usuario.id }, select: { year: true } });
    if (!perfil) redirect("/?acesso=negado");
    const abas = montarHistorico(await lancamentosDoResidente(usuario.id));
    const aba = lerAba(filtros.aba) ?? abaInicial(abas, perfil.year);
    return (
      <>
        <CabecalhoPagina
          titulo="Histórico"
          descricao="Suas notas em cada quadrimestre nas três dimensões avaliadas (Teórica, Prática e Ético-profissional) e a média anual de cada uma."
        />
        <div className="max-w-5xl">
          <HistoricoNotas
            abas={abas}
            abaAtiva={aba}
            hrefAba={(a) => `/desempenho/historico?aba=${a}`}
            notaMinima={parametros.notaMinima}
          />
        </div>
      </>
    );
  }

  // Coordenação: escolhe o residente.
  const residentes = await db.residentProfile.findMany({
    select: { userId: true, year: true, user: { select: { name: true, active: true } } },
  });
  residentes.sort(
    (a, b) =>
      Number(b.user.active) - Number(a.user.active) ||
      a.year.localeCompare(b.year) ||
      a.user.name.localeCompare(b.user.name, "pt-BR"),
  );
  const escolhido = residentes.find((r) => r.userId === filtros.residente);
  const abas = escolhido ? montarHistorico(await lancamentosDoResidente(escolhido.userId)) : null;
  const aba = escolhido && abas ? (lerAba(filtros.aba) ?? abaInicial(abas, escolhido.year)) : null;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <CabecalhoPagina
          titulo="Histórico"
          descricao="Notas dos residentes por quadrimestre e média anual de cada dimensão. O residente vê as próprias notas assim que elas são lançadas."
        />
        <Link
          href="/desempenho/historico/lancar"
          className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-navy/90"
        >
          <PenLine size={16} aria-hidden="true" />
          Lançar notas
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="Residentes" className="rounded-2xl border border-line bg-surface p-3 shadow-card">
          {ANOS_RESIDENTE.map((ano) => {
            const doAno = residentes.filter((r) => r.user.active && r.year === ano);
            if (doAno.length === 0) return null;
            return (
              <div key={ano} className="mb-3 last:mb-0">
                <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{ano}</p>
                <ul className="flex flex-col gap-0.5">
                  {doAno.map((r) => (
                    <li key={r.userId}>
                      <Link
                        href={`/desempenho/historico?residente=${r.userId}`}
                        aria-current={r.userId === escolhido?.userId ? "page" : undefined}
                        className={`block rounded-lg px-2 py-1.5 text-sm ${
                          r.userId === escolhido?.userId
                            ? "bg-active font-medium text-petrol-text"
                            : "text-ink-secondary hover:bg-bg hover:text-navy"
                        }`}
                      >
                        {r.user.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {residentes.some((r) => !r.user.active) && (
            <div>
              <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">Inativos</p>
              <ul className="flex flex-col gap-0.5">
                {residentes
                  .filter((r) => !r.user.active)
                  .map((r) => (
                    <li key={r.userId}>
                      <Link
                        href={`/desempenho/historico?residente=${r.userId}`}
                        aria-current={r.userId === escolhido?.userId ? "page" : undefined}
                        className="block rounded-lg px-2 py-1.5 text-sm text-ink-muted hover:bg-bg hover:text-navy"
                      >
                        {r.user.name}
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </nav>

        <div>
          {escolhido && abas && aba ? (
            <>
              <h2 className="mb-3 text-lg font-semibold text-navy">
                {escolhido.user.name}{" "}
                <span className="text-sm font-normal text-ink-secondary">· hoje {escolhido.year}</span>
              </h2>
              <HistoricoNotas
                abas={abas}
                abaAtiva={aba}
                hrefAba={(a) => `/desempenho/historico?residente=${escolhido.userId}&aba=${a}`}
                notaMinima={parametros.notaMinima}
              />
            </>
          ) : (
            <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-ink-muted">
              Escolha um residente para ver o histórico de notas.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
