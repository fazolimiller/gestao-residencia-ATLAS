import type { Metadata } from "next";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { NavegadorMes } from "@/components/escala/navegador-mes";
import { ListaAlertas } from "@/components/escala/lista-alertas";
import { listarLocais, listarResidentes, mapasDeNomes } from "@/lib/escala/consultas";
import { dataCurta } from "@/lib/escala/descricao";
import { diaDaSemanaNumero, diasEntre, ehDiaUtil } from "@/lib/escala/regras";
import { calcularAlertasDoMes, diaIso, limitesDoMes, normalizarMes, paraDate } from "@/lib/escala/servico";
import { removerDiaria } from "@/server/escala-acoes";
import { FormularioDiarias } from "./formulario-diarias";
import { EscalarNaCelula } from "./escalar-na-celula";

export const metadata: Metadata = { title: "Escalas diárias" };

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export default async function Diarias({ searchParams }: PageProps<"/escalas/diarias">) {
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "escala.gerenciar");

  const p = await searchParams;
  const mes = normalizarMes(p.mes);
  const { inicio, fim } = limitesDoMes(mes);

  const [locais, atribuicoes, feriadosDb, residentes, alertas, nomes] = await Promise.all([
    listarLocais("DAILY"),
    db.dailyAssignment.findMany({
      where: {
        date: { gte: paraDate(inicio), lte: paraDate(fim) },
        ...(coordenacao ? {} : { status: "PUBLISHED" as const }),
      },
      select: {
        id: true,
        date: true,
        siteId: true,
        status: true,
        resident: { select: { user: { select: { name: true } } } },
      },
    }),
    db.holiday.findMany({ where: { date: { gte: paraDate(inicio), lte: paraDate(fim) } } }),
    listarResidentes(),
    coordenacao ? calcularAlertasDoMes(mes) : Promise.resolve([]),
    mapasDeNomes(),
  ]);

  const feriados = new Map(feriadosDb.map((f) => [diaIso(f.date), f.name]));
  const feriadosSet = new Set(feriados.keys());
  const alertasDiarios = alertas.filter((a) => a.codigo === "FALTA_COBERTURA" || a.codigo === "RESIDENTE_INDISPONIVEL");

  return (
    <>
      <CabecalhoPagina
        titulo="Escalas diárias"
        descricao="Quem fica em cada local nos dias úteis. Endoscopia e ambulatório precisam de cobertura todos os dias úteis."
      />
      {coordenacao && (
        <p className="mb-4 rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-secondary">
          <strong className="text-navy">Como escalar:</strong> em cada dia útil, use o campo &quot;+ Escalar...&quot; da coluna do
          local, escolha o residente e clique em OK. Para escalar a mesma pessoa em vários dias de uma vez, use o
          formulário &quot;Escalar residente em um local&quot; no fim da página. Tudo fica em rascunho até a publicação na tela de Plantões.
        </p>
      )}
      <NavegadorMes mes={mes} montarHref={(m) => `/escalas/diarias?mes=${m}`} />

      {coordenacao && (
        <div className="mb-4">
          <ListaAlertas alertas={alertasDiarios} residentes={nomes.residentes} locais={nomes.locais} />
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <caption className="sr-only">Escalas diárias do mês</caption>
          <thead className="border-b border-line text-ink-secondary">
            <tr>
              <th scope="col" className="px-3 py-2.5 font-medium">Dia</th>
              {locais.map((l) => (
                <th key={l.id} scope="col" className="px-3 py-2.5 font-medium">
                  {l.name}
                  {l.dailyCoverage > 0 && <span className="ml-1 text-xs font-normal text-ink-muted">(exige {l.dailyCoverage})</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {diasEntre(inicio, fim).map((d) => {
              const util = ehDiaUtil(d, feriadosSet);
              return (
                <tr key={d} className={`border-b border-line last:border-0 ${util ? "" : "bg-bg/70 text-ink-muted"}`}>
                  <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-medium">
                    {dataCurta(d).slice(0, 5)} <span className="capitalize text-xs font-normal">{SEMANA[diaDaSemanaNumero(d)]}</span>
                    {feriados.get(d) && <div className="text-[11px] font-normal text-danger">{feriados.get(d)}</div>}
                  </th>
                  {locais.map((l) => {
                    const lista = atribuicoes.filter((a) => diaIso(a.date) === d && a.siteId === l.id);
                    const faltando = util && l.dailyCoverage > 0 && lista.length < l.dailyCoverage;
                    return (
                      <td key={l.id} className={`px-3 py-2 align-top ${faltando && coordenacao ? "bg-warning/10" : ""}`}>
                        <ul className="flex flex-col gap-1">
                          {lista.map((a) => (
                            <li key={a.id} className="flex items-center justify-between gap-2">
                              <span className={a.status === "DRAFT" ? "italic" : ""}>
                                {a.resident.user.name}
                                {a.status === "DRAFT" && <span className="ml-1 text-[11px] text-ink-muted">(rascunho)</span>}
                              </span>
                              {coordenacao && (
                                <BotaoAcao acao={removerDiaria.bind(null, a.id)} rotulo="Remover" variante="discreto" />
                              )}
                            </li>
                          ))}
                          {faltando && coordenacao && (
                            <li className="text-xs font-medium text-warning">Falta cobertura</li>
                          )}
                        </ul>
                        {coordenacao && util && (
                          <EscalarNaCelula localId={l.id} data={d} nomeLocal={l.name} residentes={residentes} />
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {coordenacao && (
        <div className="mt-6 max-w-2xl">
          <Cartao titulo="Escalar residente em um local">
            <FormularioDiarias
              locais={locais.map((l) => ({ id: l.id, nome: l.name }))}
              residentes={residentes}
              dataInicial={inicio}
            />
            <p className="mt-3 text-xs text-ink-muted">
              Só os dias úteis do período entram (fins de semana e feriados cadastrados ficam de fora). A publicação é feita na tela de Plantões.
            </p>
          </Cartao>
        </div>
      )}
    </>
  );
}
