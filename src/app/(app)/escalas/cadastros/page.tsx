import type { Metadata } from "next";
import Link from "next/link";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { diaDaSemana, formatarDiaCalendario } from "@/lib/datas";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { LinhaServico } from "./linha-servico";
import { FormularioServico } from "./formulario-servico";
import { FormulariosFeriado, BotaoExcluirFeriado } from "./feriados-ui";

export const metadata: Metadata = { title: "Serviços e feriados" };

export default async function Cadastros({ searchParams }: PageProps<"/escalas/cadastros">) {
  await exigirPermissao("cadastros.gerenciar");

  const filtros = await searchParams;
  const anoAtual = new Date().getFullYear();
  const pedido = typeof filtros.ano === "string" ? Number(filtros.ano) : anoAtual;
  const ano = Number.isInteger(pedido) && pedido >= 2020 && pedido <= 2100 ? pedido : anoAtual;

  const [servicos, feriados] = await Promise.all([
    db.site.findMany({ orderBy: [{ active: "desc" }, { kind: "asc" }, { name: "asc" }] }),
    db.holiday.findMany({
      where: {
        date: { gte: new Date(Date.UTC(ano, 0, 1)), lte: new Date(Date.UTC(ano, 11, 31)) },
      },
      orderBy: { date: "asc" },
    }),
  ]);

  return (
    <>
      <CabecalhoPagina
        titulo="Serviços e feriados"
        descricao="Locais de estágio, escalas diárias e plantões, e o calendário de feriados."
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Cartao titulo="Serviços e locais">
            <ul className="divide-y divide-line">
              {servicos.map((s) => (
                <LinhaServico
                  key={s.id}
                  servico={{
                    id: s.id,
                    nome: s.name,
                    tipo: s.kind,
                    usos: s.uses,
                    cobertura: s.dailyCoverage,
                    ativo: s.active,
                  }}
                />
              ))}
              {servicos.length === 0 && (
                <li className="py-4 text-ink-muted">Nenhum serviço cadastrado ainda.</li>
              )}
            </ul>
          </Cartao>
          <Cartao titulo="Novo serviço">
            <FormularioServico />
          </Cartao>
        </div>

        <div className="flex flex-col gap-4">
          <Cartao titulo={`Feriados de ${ano}`}>
            <nav aria-label="Escolher o ano" className="mb-3 flex gap-2 text-sm">
              {[ano - 1, ano, ano + 1].map((a) => (
                <Link
                  key={a}
                  href={`/escalas/cadastros?ano=${a}`}
                  aria-current={a === ano ? "page" : undefined}
                  className={`rounded-md px-3 py-1.5 ${
                    a === ano ? "bg-active font-medium text-petrol" : "text-ink-secondary hover:bg-bg"
                  }`}
                >
                  {a}
                </Link>
              ))}
            </nav>
            <ul className="divide-y divide-line">
              {feriados.map((f) => (
                <li key={f.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <div className="font-medium text-navy">{f.name}</div>
                    <div className="text-xs capitalize text-ink-muted">
                      {formatarDiaCalendario(f.date)} · {diaDaSemana(f.date)}
                    </div>
                  </div>
                  <BotaoExcluirFeriado id={f.id} />
                </li>
              ))}
              {feriados.length === 0 && (
                <li className="py-4 text-ink-muted">Nenhum feriado cadastrado em {ano}.</li>
              )}
            </ul>
          </Cartao>
          <Cartao titulo="Cadastrar feriados">
            <FormulariosFeriado ano={ano} />
          </Cartao>
        </div>
      </div>
    </>
  );
}
