import type { Metadata } from "next";
import Link from "next/link";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { ListaAlertas } from "@/components/escala/lista-alertas";
import { listarLocais, listarResidentes, mapasDeNomes } from "@/lib/escala/consultas";
import { diaIso, paraDate, periodoParaRegra } from "@/lib/escala/servico";
import { estagiosSobrepostos } from "@/lib/escala/regras";
import { QuadroRodizio } from "./quadro-rodizio";

export const metadata: Metadata = { title: "Quadro de rodízio" };

export default async function Rodizio({ searchParams }: PageProps<"/escalas/rodizio">) {
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "escala.gerenciar");

  const filtros = await searchParams;
  const anoAtual = new Date().getUTCFullYear();
  const pedido = typeof filtros.ano === "string" ? Number(filtros.ano) : anoAtual;
  const ano = Number.isInteger(pedido) && pedido >= 2020 && pedido <= 2100 ? pedido : anoAtual;

  const inicioAno = paraDate(`${ano}-01-01`);
  const fimAno = paraDate(`${ano}-12-31`);

  const [residentes, periodosDb, servicos, nomes] = await Promise.all([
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
        site: { select: { id: true, name: true, kind: true } },
      },
    }),
    listarLocais("ROTATION"),
    coordenacao ? mapasDeNomes() : Promise.resolve({ residentes: new Map<string, string>(), locais: new Map<string, string>() }),
  ]);

  const alertas = coordenacao ? estagiosSobrepostos(periodosDb.map(periodoParaRegra)) : [];
  const conflitos = [...new Set(alertas.flatMap((a) => a.referencias))];

  return (
    <>
      <CabecalhoPagina
        titulo="Quadro de rodízio"
        descricao={
          coordenacao
            ? "Estágios de 30 dias e férias. Clique em um período para editar ou excluir, e em + para adicionar."
            : "Estágios de 30 dias e férias de cada residente ao longo do ano."
        }
      />

      <nav aria-label="Escolher o ano" className="mb-4 flex gap-2 text-sm">
        {[ano - 1, ano, ano + 1].map((a) => (
          <Link
            key={a}
            href={`/escalas/rodizio?ano=${a}`}
            aria-current={a === ano ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 ${a === ano ? "bg-active font-medium text-petrol-text" : "text-ink-secondary hover:bg-surface"}`}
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
        <span className="rounded bg-active px-2 py-1 text-petrol-text">Estágio interno</span>
        <span className="rounded bg-navy/10 px-2 py-1 text-navy">Estágio externo</span>
        <span className="rounded bg-success/10 px-2 py-1 text-success">Férias</span>
        {coordenacao && <span className="rounded px-2 py-1 ring-1 ring-warning">Contorno amarelo: períodos sobrepostos</span>}
      </div>

      <QuadroRodizio
        ano={ano}
        editavel={coordenacao}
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
          inicio: diaIso(p.startDate),
          fim: diaIso(p.endDate),
        }))}
      />
    </>
  );
}
