import type { Metadata } from "next";
import Link from "next/link";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { descreverAcao, detalharResumo, prefixosDaArea, ROTULO_AREA, type AreaAuditoria } from "@/lib/auditoria";
import { hojeBrasil } from "@/lib/datas";

export const metadata: Metadata = { title: "Auditoria" };

const POR_PAGINA = 50;
const AREAS = Object.keys(ROTULO_AREA).filter((a) => a !== "OUTRAS") as AreaAuditoria[];
const PERIODOS = [
  { v: "7", r: "7 dias" },
  { v: "30", r: "30 dias" },
  { v: "tudo", r: "Tudo" },
] as const;
const COR_AREA: Record<AreaAuditoria, string> = {
  ESCALAS: "bg-active text-petrol-text",
  CIENTIFICO: "bg-navy/10 text-navy",
  DESEMPENHO: "bg-gold/20 text-navy",
  CONTAS: "bg-bg text-ink-secondary ring-1 ring-inset ring-line",
  AVISOS: "bg-petrol/15 text-navy",
  OUTRAS: "bg-bg text-ink-muted ring-1 ring-inset ring-line",
};

const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });
const hora = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .filter((x) => !/^\d+$/.test(x) && !/^R\d$/.test(x))
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();

export default async function Auditoria({ searchParams }: PageProps<"/admin/auditoria">) {
  await exigirPermissao("auditoria.ver");
  const f = await searchParams;
  const area = AREAS.find((a) => a === f.area);
  const pessoa = typeof f.pessoa === "string" ? f.pessoa : "";
  const periodo = PERIODOS.find((p) => p.v === f.periodo)?.v ?? "30";
  const quantos = Math.min(Math.max(Number(f.quantos) || POR_PAGINA, POR_PAGINA), 1000);

  const hoje = hojeBrasil();
  // Início do dia de hoje no fuso da residência (03:00 UTC), menos o período.
  const desde = periodo === "tudo" ? undefined : new Date(Date.parse(`${hoje}T03:00:00Z`) - (Number(periodo) - 1) * 86_400_000);
  const where = {
    ...(area ? { OR: prefixosDaArea(area).map((p) => ({ action: { startsWith: p } })) } : {}),
    ...(pessoa === "sistema" ? { actorId: null } : pessoa ? { actorId: pessoa } : {}),
    ...(desde ? { createdAt: { gte: desde } } : {}),
  };

  const [registros, total, autores] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: quantos }),
    db.auditLog.count({ where }),
    db.auditLog.groupBy({ by: ["actorId"], where: { actorId: { not: null } } }),
  ]);
  const pessoas = await db.user.findMany({
    where: { id: { in: autores.map((a) => a.actorId!).filter(Boolean) } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const nomes = new Map(pessoas.map((u) => [u.id, u.name]));

  // Agrupa por dia (no fuso da residência).
  const ontem = dia.format(new Date(Date.parse(`${hoje}T12:00:00Z`) - 86_400_000));
  const grupos: { dia: string; itens: typeof registros }[] = [];
  for (const r of registros) {
    const d = dia.format(r.createdAt);
    if (grupos.at(-1)?.dia !== d) grupos.push({ dia: d, itens: [] });
    grupos.at(-1)!.itens.push(r);
  }
  const rotuloDia = (d: string) => {
    const br = `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
    return d === hoje ? `Hoje · ${br}` : d === ontem ? `Ontem · ${br}` : br;
  };
  const params = (mudar: Record<string, string | undefined>) => {
    const atual: Record<string, string | undefined> = { area, pessoa: pessoa || undefined, periodo: periodo === "30" ? undefined : periodo, ...mudar };
    const q = new URLSearchParams(Object.entries(atual).filter((e): e is [string, string] => !!e[1]));
    return `/admin/auditoria${q.size ? `?${q}` : ""}`;
  };

  return (
    <>
      <CabecalhoPagina titulo="Auditoria" descricao="Registro das ações administrativas. Sem dados pessoais: só quem fez, o quê e quando." />

      <section aria-label="Registros de auditoria" className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <form method="get" className="flex flex-wrap items-center gap-2">
            {periodo !== "30" && <input type="hidden" name="periodo" value={periodo} />}
            <label htmlFor="f-area" className="sr-only">Área</label>
            <select id="f-area" name="area" defaultValue={area ?? ""} className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink">
              <option value="">Todas as áreas</option>
              {AREAS.map((a) => (
                <option key={a} value={a}>{ROTULO_AREA[a]}</option>
              ))}
            </select>
            <label htmlFor="f-pessoa" className="sr-only">Pessoa</label>
            <select id="f-pessoa" name="pessoa" defaultValue={pessoa} className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink">
              <option value="">Todas as pessoas</option>
              <option value="sistema">Sistema</option>
              {pessoas.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
            <button type="submit" className="rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium text-navy hover:border-ink-muted/40">
              Filtrar
            </button>
          </form>
          <nav aria-label="Período" className="inline-flex rounded-xl bg-line/70 p-1 text-[13px]">
            {PERIODOS.map((p) => (
              <Link
                key={p.v}
                href={params({ periodo: p.v === "30" ? undefined : p.v })}
                aria-current={p.v === periodo ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 font-medium ${p.v === periodo ? "bg-surface text-navy shadow-sm" : "text-ink-secondary hover:text-navy"}`}
              >
                {p.r}
              </Link>
            ))}
          </nav>
        </div>

        {registros.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-ink-muted">Nenhum registro encontrado com esses filtros.</p>
        ) : (
          grupos.map((g) => (
            <div key={g.dia}>
              <h2 className="border-b border-line bg-bg px-5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                {rotuloDia(g.dia)}
              </h2>
              <ul>
                {g.itens.map((r) => {
                  const { rotulo, area: a } = descreverAcao(r.action);
                  const detalhe = detalharResumo(r.action, r.summary);
                  const autor = r.actorId ? (nomes.get(r.actorId) ?? "Conta excluída") : "Sistema";
                  return (
                    <li
                      key={r.id}
                      className="grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 border-b border-line px-5 py-2.5 text-[13px] last:border-0 md:grid-cols-[3rem_7.5rem_minmax(0,1fr)_12rem]"
                    >
                      <span className="text-xs tabular-nums text-ink-muted">{hora.format(r.createdAt)}</span>
                      <span className={`w-fit rounded-md px-2 py-0.5 text-[11px] font-semibold ${COR_AREA[a]} max-md:col-start-2`}>{ROTULO_AREA[a]}</span>
                      <span className="min-w-0 max-md:col-start-2">
                        <span className="block font-semibold text-navy">{rotulo}</span>
                        {detalhe && <span className="block text-xs text-ink-secondary">{detalhe}</span>}
                        <span className="block font-mono text-[11px] text-ink-muted">
                          {r.action}
                          {r.entityId ? ` · ${r.entity} · ${r.entityId.slice(0, 8)}` : ` · ${r.entity}`}
                        </span>
                      </span>
                      <span className="flex min-w-0 items-center gap-2 text-xs text-ink-secondary max-md:col-start-2">
                        <span
                          aria-hidden="true"
                          className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[9.5px] font-bold ${r.actorId ? "bg-navy text-white" : "bg-ink-muted/40 text-navy"}`}
                        >
                          {r.actorId ? iniciais(autor) : "S"}
                        </span>
                        <span className="truncate">{autor}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
        {total > registros.length && (
          <Link
            href={`${params({})}${params({}).includes("?") ? "&" : "?"}quantos=${quantos + POR_PAGINA}`}
            scroll={false}
            className="block border-t border-line py-3 text-center text-[13px] font-medium text-petrol-text hover:bg-bg/60"
          >
            Carregar mais {Math.min(POR_PAGINA, total - registros.length)}
          </Link>
        )}
      </section>
    </>
  );
}
