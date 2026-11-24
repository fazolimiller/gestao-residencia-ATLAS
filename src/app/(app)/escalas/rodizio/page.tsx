import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { formatarDiaCalendario } from "@/lib/datas";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { ListaAlertas } from "@/components/escala/lista-alertas";
import { listarLocais, listarResidentes, mapasDeNomes } from "@/lib/escala/consultas";
import { diaIso, paraDate, periodoParaRegra } from "@/lib/escala/servico";
import { estagiosSobrepostos } from "@/lib/escala/regras";
import { excluirPeriodo } from "@/server/escala-acoes";
import { FormularioPeriodo } from "./formulario-periodo";

export const metadata: Metadata = { title: "Quadro de rodízio" };

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export default async function Rodizio({ searchParams }: PageProps<"/escalas/rodizio">) {
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "escala.gerenciar");

  const filtros = await searchParams;
  const anoAtual = new Date().getUTCFullYear();
  const pedido = typeof filtros.ano === "string" ? Number(filtros.ano) : anoAtual;
  const ano = Number.isInteger(pedido) && pedido >= 2020 && pedido <= 2100 ? pedido : anoAtual;

  const inicioAno = paraDate(`${ano}-01-01`);
  const fimAno = paraDate(`${ano}-12-31`);

  const [residentes, periodosDb, locaisEstagio, nomes] = await Promise.all([
    listarResidentes(),
    db.rotation.findMany({
      where: { startDate: { lte: fimAno }, endDate: { gte: inicioAno } },
      orderBy: { startDate: "asc" },
      select: {
        id: true,
        residentId: true,
        type: true,
        startDate: true,
        endDate: true,
        site: { select: { name: true, kind: true } },
      },
    }),
    coordenacao ? listarLocais("ROTATION") : Promise.resolve([]),
    coordenacao ? mapasDeNomes() : Promise.resolve({ residentes: new Map(), locais: new Map() }),
  ]);

  const alertas = coordenacao ? estagiosSobrepostos(periodosDb.map(periodoParaRegra)) : [];

  function periodosDoMes(residenteId: string, mes: number) {
    const ini = `${ano}-${String(mes + 1).padStart(2, "0")}-01`;
    const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
    const fim = `${ano}-${String(mes + 1).padStart(2, "0")}-${String(ultimo).padStart(2, "0")}`;
    return periodosDb.filter(
      (p) => p.residentId === residenteId && diaIso(p.startDate) <= fim && diaIso(p.endDate) >= ini,
    );
  }

  const estilo = (p: (typeof periodosDb)[number]) =>
    p.type === "VACATION"
      ? "bg-success/10 text-success"
      : p.site?.kind === "EXTERNAL"
        ? "bg-navy/10 text-navy"
        : "bg-active text-petrol";

  return (
    <>
      <CabecalhoPagina
        titulo="Quadro de rodízio"
        descricao="Estágios de 30 dias e férias de cada residente ao longo do ano."
      />

      <nav aria-label="Escolher o ano" className="mb-4 flex gap-2 text-sm">
        {[ano - 1, ano, ano + 1].map((a) => (
          <Link
            key={a}
            href={`/escalas/rodizio?ano=${a}`}
            aria-current={a === ano ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 ${a === ano ? "bg-active font-medium text-petrol" : "text-ink-secondary hover:bg-surface"}`}
          >
            {a}
          </Link>
        ))}
      </nav>

      {coordenacao && (
        <div className="mb-4">
          <ListaAlertas alertas={alertas} residentes={nomes.residentes} locais={nomes.locais} />
        </div>
      )}

      <div className="mb-3 flex flex-wrap gap-3 text-xs text-ink-secondary" aria-label="Legenda">
        <span className="rounded bg-active px-2 py-1 text-petrol">Estágio interno</span>
        <span className="rounded bg-navy/10 px-2 py-1 text-navy">Estágio externo</span>
        <span className="rounded bg-success/10 px-2 py-1 text-success">Férias</span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[960px] border-collapse text-left text-xs">
          <caption className="sr-only">Quadro de rodízio de {ano}</caption>
          <thead className="border-b border-line text-ink-secondary">
            <tr>
              <th scope="col" className="sticky left-0 bg-surface px-3 py-2.5 font-medium">Residente</th>
              {MESES.map((m) => (
                <th key={m} scope="col" className="px-2 py-2.5 text-center font-medium capitalize">{m}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {residentes.length === 0 && (
              <tr>
                <td colSpan={13} className="px-3 py-6 text-center text-ink-muted">Nenhum residente cadastrado.</td>
              </tr>
            )}
            {residentes.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0">
                <th scope="row" className="sticky left-0 bg-surface px-3 py-2 text-left font-medium text-navy">
                  {r.nome}
                  <span className="ml-1.5 font-normal text-ink-muted">{r.ano}</span>
                </th>
                {MESES.map((_, mes) => (
                  <td key={mes} className="px-1 py-1.5 align-top">
                    <div className="flex flex-col gap-1">
                      {periodosDoMes(r.id, mes).map((p) => (
                        <span
                          key={p.id}
                          title={`${formatarDiaCalendario(p.startDate)} a ${formatarDiaCalendario(p.endDate)}`}
                          className={`truncate rounded px-1.5 py-1 ${estilo(p)}`}
                        >
                          {p.type === "VACATION" ? "Férias" : p.site?.name}
                        </span>
                      ))}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {coordenacao && (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <Cartao titulo="Novo estágio ou férias">
            <FormularioPeriodo
              residentes={residentes}
              servicos={locaisEstagio.map((l) => ({ id: l.id, nome: l.name, tipo: l.kind }))}
            />
          </Cartao>
          <Cartao titulo={`Períodos cadastrados em ${ano}`}>
            {periodosDb.length === 0 ? (
              <p>Nenhum período cadastrado neste ano.</p>
            ) : (
              <ul className="max-h-96 divide-y divide-line overflow-y-auto">
                {periodosDb.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                    <div>
                      <div className="font-medium text-navy">
                        {nomes.residentes.get(p.residentId)} · {p.type === "VACATION" ? "Férias" : p.site?.name}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {formatarDiaCalendario(p.startDate)} a {formatarDiaCalendario(p.endDate)}
                      </div>
                    </div>
                    <BotaoAcao
                      acao={excluirPeriodo.bind(null, p.id)}
                      rotulo="Excluir"
                      variante="discreto"
                      perigo
                      confirmacao="Excluir este período do rodízio?"
                    />
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>
      )}
    </>
  );
}
