import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";

export const metadata: Metadata = { title: "Auditoria" };

const FORMATO = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

export default async function Auditoria({ searchParams }: PageProps<"/admin/auditoria">) {
  await exigirPermissao("auditoria.ver");
  const filtros = await searchParams;
  const acao = typeof filtros.acao === "string" ? filtros.acao.trim() : "";
  const ator = typeof filtros.ator === "string" ? filtros.ator.trim() : "";

  const registros = await db.auditLog.findMany({
    where: {
      ...(acao ? { action: { contains: acao } } : {}),
      ...(ator ? { actorId: ator } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const nomes = new Map(
    (
      await db.user.findMany({
        where: { id: { in: registros.map((r) => r.actorId).filter((x): x is string => !!x) } },
        select: { id: true, name: true },
      })
    ).map((u) => [u.id, u.name]),
  );

  return (
    <>
      <CabecalhoPagina titulo="Auditoria" descricao="Registro das ações administrativas (últimos 100)." />
      <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="acao" className="block text-sm font-medium text-navy">Ação</label>
          <input
            id="acao"
            name="acao"
            defaultValue={acao}
            placeholder="ex.: usuario.criado"
            className="mt-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="ator" className="block text-sm font-medium text-navy">Identificador do autor</label>
          <input
            id="ator"
            name="ator"
            defaultValue={ator}
            className="mt-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg border border-navy px-4 py-2 text-sm font-medium text-navy hover:bg-bg"
        >
          Filtrar
        </button>
      </form>
      <div className="relative overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
        <table className="w-full min-w-[640px] text-left text-sm">
          <caption className="sr-only">Registros de auditoria</caption>
          <thead className="border-b border-line text-ink-secondary">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Quando</th>
              <th scope="col" className="px-4 py-3 font-medium">Autor</th>
              <th scope="col" className="px-4 py-3 font-medium">Ação</th>
              <th scope="col" className="px-4 py-3 font-medium">Alvo</th>
            </tr>
          </thead>
          <tbody>
            {registros.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-ink-muted">
                  Nenhum registro encontrado.
                </td>
              </tr>
            )}
            {registros.map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3 text-ink-secondary">{FORMATO.format(r.createdAt)}</td>
                <td className="px-4 py-3">{r.actorId ? (nomes.get(r.actorId) ?? r.actorId) : "Sistema"}</td>
                <td className="px-4 py-3 font-mono text-xs">{r.action}</td>
                <td className="px-4 py-3 text-xs text-ink-muted">
                  {r.entity}
                  {r.entityId ? ` · ${r.entityId.slice(0, 8)}` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
