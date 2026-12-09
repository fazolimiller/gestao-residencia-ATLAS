import type { Metadata } from "next";
import { FileDown } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { ListaAlertas } from "@/components/escala/lista-alertas";
import { listarLocais, listarResidentesDoCiclo, mapasDeNomes } from "@/lib/escala/consultas";
import { diaIso, paraDate, periodoParaRegra } from "@/lib/escala/servico";
import { estagiosSobrepostos } from "@/lib/escala/regras";
import { hojeBrasil } from "@/lib/datas";
import { QuadroRodizio } from "./quadro-rodizio";
import { Segmentado } from "@/components/ui/segmentado";
import { CORES_SERVICO, corDoServico } from "@/lib/escala/cores";
import { cicloDaData, fimDoCiclo, inicioDoCiclo, rotuloDoCiclo } from "@/lib/virada-ano";

export const metadata: Metadata = { title: "Quadro de rodízio" };

export default async function Rodizio({ searchParams }: PageProps<"/escalas/rodizio">) {
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "escala.gerenciar");

  const filtros = await searchParams;
  // O quadro segue o ano da residência: de 01/03 a 28 ou 29/02 (`ano` é o ano em que o ciclo começa).
  const cicloAtual = cicloDaData(hojeBrasil());
  const pedido = typeof filtros.ano === "string" ? Number(filtros.ano) : cicloAtual;
  const ano = Number.isInteger(pedido) && pedido >= 2020 && pedido <= 2100 ? pedido : cicloAtual;

  const inicioAno = paraDate(inicioDoCiclo(ano));
  const fimAno = paraDate(fimDoCiclo(ano));

  const [residentes, periodosDb, servicos, nomes] = await Promise.all([
    listarResidentesDoCiclo(ano),
    db.rotation.findMany({
      where: { startDate: { lte: fimAno }, endDate: { gte: inicioAno } },
      orderBy: { startDate: "asc" },
      select: {
        id: true,
        residentId: true,
        type: true,
        startDate: true,
        endDate: true,
        site: { select: { id: true, name: true, kind: true, color: true } },
      },
    }),
    listarLocais("ROTATION"),
    coordenacao ? mapasDeNomes() : Promise.resolve({ residentes: new Map<string, string>(), locais: new Map<string, string>() }),
  ]);

  const alertas = coordenacao ? estagiosSobrepostos(periodosDb.map(periodoParaRegra)) : [];
  const conflitos = [...new Set(alertas.flatMap((a) => a.referencias))];
  // Legenda: cada serviço que aparece no ano, com a cor dele.
  const servicosNoAno = [...new Map(periodosDb.flatMap((p) => (p.site ? [[p.site.id, p.site] as const] : []))).values()].sort((a, b) =>
    a.name.localeCompare(b.name, "pt-BR"),
  );

  return (
    <>
      <CabecalhoPagina
        titulo="Quadro de rodízio"
        descricao={`Estágios e férias de cada residente no ano da residência ${rotuloDoCiclo(ano)} (março a fevereiro). O ano de cada residente é o desse período.`}
        acoes={
          <>
            <a
              href={`/escalas/rodizio/pdf?ano=${ano}`}
              download
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-navy hover:border-ink-muted/40"
            >
              <FileDown size={16} aria-hidden="true" />
              Exportar PDF
            </a>
            <Segmentado rotulo="Escolher o ano" opcoes={[ano - 1, ano, ano + 1].map((a) => ({ chave: String(a), href: `/escalas/rodizio?ano=${a}`, rotulo: rotuloDoCiclo(a), ativo: a === ano }))} />
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        {coordenacao && <ListaAlertas alertas={alertas} residentes={nomes.residentes} locais={nomes.locais} />}
        <ul aria-label="Legenda" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-secondary">
          {servicosNoAno.map((s) => (
            <li key={s.id} className="inline-flex items-center gap-2">
              <span className={`h-3 w-6 rounded ${CORES_SERVICO[corDoServico(s.color, s.kind)].classe}`} aria-hidden="true" />
              {s.name}
              {s.kind === "EXTERNAL" && <span className="text-ink-muted">(externo)</span>}
            </li>
          ))}
          <li className="inline-flex items-center gap-2">
            <span className="h-3 w-6 rounded bg-gold/20 shadow-[inset_3px_0_0_var(--atlas-gold)]" aria-hidden="true" />
            Férias
          </li>
          {coordenacao && (
            <li className="inline-flex items-center gap-2">
              <span className="h-3 w-6 rounded ring-2 ring-inset ring-danger" aria-hidden="true" />
              Períodos sobrepostos
            </li>
          )}
          <li className="inline-flex items-center gap-2">
            <span className="h-3 w-0.5 bg-danger" aria-hidden="true" />
            Hoje
          </li>
        </ul>
      </div>

      <QuadroRodizio
        ano={ano}
        editavel={coordenacao}
        hoje={hojeBrasil()}
        residentes={residentes}
        servicos={servicos.map((s) => ({ id: s.id, nome: s.name, tipo: s.kind }))}
        conflitos={conflitos}
        periodos={periodosDb.map((p) => ({
          id: p.id,
          residenteId: p.residentId,
          tipo: p.type,
          servicoId: p.site?.id ?? null,
          servicoNome: p.site?.name ?? null,
          servicoTipo: p.site?.kind ?? null,
          servicoCor: p.site ? corDoServico(p.site.color, p.site.kind) : null,
          inicio: diaIso(p.startDate),
          fim: diaIso(p.endDate),
        }))}
      />
    </>
  );
}
