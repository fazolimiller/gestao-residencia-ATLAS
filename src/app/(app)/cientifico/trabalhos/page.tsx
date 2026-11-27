import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Plus } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { nomeCurto } from "@/lib/nome-curto";
import {
  contagensDeTrabalhos,
  listarProjetos,
  orientadoresDosTrabalhos,
  resumoDosTrabalhos,
  type FiltroTrabalhos,
  type ResumoProjeto,
} from "@/lib/cientifico/consultas";
import { formatarDiaCalendario, hojeDia } from "@/lib/datas";
import {
  DESCRICAO_FASE,
  ETAPAS,
  ROTULO_ETAPA,
  ROTULO_FASE,
  ROTULO_SITUACAO,
  ROTULO_TIPO_ESTUDO,
  prazoRelativo,
  type Fase,
  type TipoEstudo,
} from "@/lib/cientifico/regras";
import type { AnoResidencia } from "@/lib/escala/regras/tipos";

export const metadata: Metadata = { title: "Trabalhos científicos" };

const FILTROS: FiltroTrabalhos[] = ["todos", "meus", "atrasados", "concluidos"];
const ROTULO_FILTRO: Record<FiltroTrabalhos, string> = {
  todos: "Todos",
  meus: "Meus trabalhos",
  atrasados: "Atrasados",
  concluidos: "Concluídos",
};
const FASES: Fase[] = ["PROJETO", "EXECUCAO", "PUBLICACAO", "ENCERRADO"];
const TOM_PRAZO = { normal: "text-navy", perto: "text-warning", vencido: "text-danger" } as const;

function MiniLinha({ passos }: { passos: ResumoProjeto["passos"] }) {
  const feitas = passos.filter((p) => p.state === "DONE").length;
  const puladas = passos.filter((p) => p.state === "SKIPPED").length;
  const atrasadas = passos.filter((p) => p.atrasada).length;
  return (
    <div
      role="img"
      aria-label={`${feitas} etapas concluídas, ${puladas} não se aplicam${atrasadas ? `, ${atrasadas} atrasada${atrasadas > 1 ? "s" : ""}` : ""}, de ${passos.length}`}
      className="grid grid-cols-11 gap-[3px]"
    >
      {passos.map((p) => (
        <i
          key={p.stage}
          className={`h-1.5 rounded-sm ${
            p.atrasada
              ? "bg-danger"
              : p.state === "DONE"
                ? "bg-navy"
                : p.state === "IN_PROGRESS"
                  ? "bg-petrol shadow-[0_0_0_2px_rgb(72_166_166/0.35)]"
                  : p.state === "SKIPPED"
                    ? "border border-dashed border-ink-muted"
                    : "bg-line"
          }`}
        />
      ))}
    </div>
  );
}

function tipoDe(r: ResumoProjeto) {
  return r.tipo === "OTHER" && r.tipoOutro ? r.tipoOutro : ROTULO_TIPO_ESTUDO[r.tipo as TipoEstudo];
}

function SeloEtapa({ r }: { r: ResumoProjeto }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        r.atrasado ? "bg-danger/10 text-danger" : r.fase === "ENCERRADO" ? "bg-bg text-ink-muted ring-1 ring-inset ring-line" : "bg-active text-petrol-text"
      }`}
    >
      {r.atrasado && <AlertTriangle size={13} aria-hidden="true" />}
      {r.situacao !== "ACTIVE" ? ROTULO_SITUACAO[r.situacao] : ROTULO_ETAPA[r.etapaAtual]}
      {r.atrasado && " · atrasado"}
    </span>
  );
}

function Prazo({ r, hoje, compacto = false }: { r: ResumoProjeto; hoje: Date; compacto?: boolean }) {
  if (r.fase === "ENCERRADO") return <span className="text-xs text-ink-muted">{r.situacao === "ACTIVE" ? "Concluído" : ROTULO_SITUACAO[r.situacao]}</span>;
  if (!r.proximaData) return <span className="text-xs text-ink-muted">Sem data prevista</span>;
  const p = prazoRelativo(r.proximaData, hoje);
  return (
    <span className="text-[12.5px] text-ink-secondary">
      <b className={`font-semibold ${TOM_PRAZO[p.tom]}`}>{p.texto}</b>
      {!compacto && (
        <span className="block text-[11.5px] text-ink-muted">
          {r.proximaDataEtapa ? `${ROTULO_ETAPA[r.proximaDataEtapa]} · ` : "Prazo final · "}
          {formatarDiaCalendario(r.proximaData)}
        </span>
      )}
    </span>
  );
}

export default async function Trabalhos({ searchParams }: PageProps<"/cientifico/trabalhos">) {
  const usuario = await exigirPermissao("cientifico.ver");
  const p = await searchParams;
  const filtro = FILTROS.find((f) => f === p.f) ?? "todos";
  const busca = typeof p.q === "string" ? p.q.slice(0, 100) : "";
  const tipo = typeof p.t === "string" && p.t in ROTULO_TIPO_ESTUDO ? p.t : "";
  const orientadorId = typeof p.o === "string" ? p.o : "";
  const quadro = p.ver === "quadro";
  const hoje = hojeDia();

  const [projetos, contagens, resumo, orientadores] = await Promise.all([
    listarProjetos({ usuarioId: usuario.id, filtro, busca, hoje, tipo: tipo || undefined, orientadorId: orientadorId || undefined }),
    contagensDeTrabalhos(usuario.id, hoje),
    resumoDosTrabalhos(hoje),
    orientadoresDosTrabalhos(),
  ]);

  const href = (mudar: Record<string, string | undefined>) => {
    const atual: Record<string, string | undefined> = {
      f: filtro === "todos" ? undefined : filtro,
      q: busca || undefined,
      t: tipo || undefined,
      o: orientadorId || undefined,
      ver: quadro ? "quadro" : undefined,
      ...mudar,
    };
    const q = new URLSearchParams(Object.entries(atual).filter((e): e is [string, string] => !!e[1]));
    return `/cientifico/trabalhos${q.size ? `?${q}` : ""}`;
  };

  return (
    <>
      <CabecalhoPagina
        titulo="Trabalhos"
        descricao="TCC, artigos e apresentações da residência. Todos veem todos os trabalhos; só quem participa edita."
        acoes={
          <Link
            href="/cientifico/trabalhos/novo"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-semibold text-white shadow-card hover:bg-navy/90"
          >
            <Plus size={16} aria-hidden="true" />
            Novo trabalho
          </Link>
        }
      />

      <dl className="mb-5 grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-surface shadow-card lg:grid-cols-4">
        {[
          { n: resumo.andamento, r: "em andamento", cor: "text-navy" },
          { n: resumo.atrasados, r: "com etapa atrasada", cor: resumo.atrasados ? "text-danger" : "text-navy" },
          { n: resumo.proximos, r: "prazos nos próximos 30 dias", cor: resumo.proximos ? "text-warning" : "text-navy" },
          { n: resumo.concluidosAno, r: `concluído${resumo.concluidosAno === 1 ? "" : "s"} em ${hoje.getUTCFullYear()}`, cor: "text-navy" },
        ].map((x, i) => (
          <div
            key={x.r}
            className={`flex flex-col-reverse px-5 py-3.5 ${i % 2 === 0 ? "border-r border-line" : "lg:border-r"} ${i < 2 ? "border-b border-line lg:border-b-0" : ""} lg:last:border-r-0`}
          >
            <dt className="text-xs text-ink-muted">{x.r}</dt>
            <dd className={`text-2xl font-semibold tabular-nums tracking-tight ${x.cor}`}>{x.n}</dd>
          </div>
        ))}
      </dl>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filtrar trabalhos" className="flex flex-wrap gap-2">
          {FILTROS.map((f) => (
            <Link
              key={f}
              href={href({ f: f === "todos" ? undefined : f })}
              aria-current={filtro === f ? "true" : undefined}
              className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm font-medium ${
                filtro === f ? "border-petrol bg-active font-semibold text-petrol-text" : "border-line bg-surface text-ink-secondary hover:bg-bg"
              }`}
            >
              {ROTULO_FILTRO[f]} ({contagens[f]})
            </Link>
          ))}
        </nav>
        <nav aria-label="Formato" className="inline-flex rounded-xl bg-line/70 p-1 text-[13px]">
          {[
            { v: undefined, r: "Lista" },
            { v: "quadro", r: "Quadro" },
          ].map((o) => {
            const ativo = (o.v === "quadro") === quadro;
            return (
              <Link
                key={o.r}
                href={href({ ver: o.v })}
                aria-current={ativo ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 font-medium ${ativo ? "bg-surface text-navy shadow-sm" : "text-ink-secondary hover:text-navy"}`}
              >
                {o.r}
              </Link>
            );
          })}
        </nav>
      </div>

      <form action="/cientifico/trabalhos" role="search" className="mb-5 flex flex-wrap items-center gap-2">
        {filtro !== "todos" && <input type="hidden" name="f" value={filtro} />}
        {quadro && <input type="hidden" name="ver" value="quadro" />}
        <label htmlFor="busca" className="sr-only">Buscar pelo título</label>
        <input
          id="busca"
          name="q"
          type="search"
          defaultValue={busca}
          placeholder="Buscar pelo título"
          className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted sm:w-56"
        />
        <label htmlFor="f-tipo" className="sr-only">Tipo de estudo</label>
        <select id="f-tipo" name="t" defaultValue={tipo} className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink">
          <option value="">Todos os tipos</option>
          {Object.entries(ROTULO_TIPO_ESTUDO).map(([v, r]) => (
            <option key={v} value={v}>{r}</option>
          ))}
        </select>
        <label htmlFor="f-orientador" className="sr-only">Orientador</label>
        <select id="f-orientador" name="o" defaultValue={orientadorId} className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink">
          <option value="">Todos os orientadores</option>
          {orientadores.map((o) => (
            <option key={o.id} value={o.id}>{o.nome}</option>
          ))}
        </select>
        <button type="submit" className="min-h-9 rounded-xl border border-line bg-surface px-3.5 text-sm font-medium text-navy hover:border-ink-muted/40">
          Buscar
        </button>
      </form>

      {projetos.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-sm text-ink-secondary shadow-card">
          {busca || filtro !== "todos" || tipo || orientadorId
            ? "Nenhum trabalho encontrado com esse filtro."
            : "Nenhum trabalho cadastrado ainda. Crie o primeiro em “Novo trabalho”."}
        </p>
      ) : quadro ? (
        <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-2 xl:grid-cols-4">
          {FASES.map((fase) => {
            const da = projetos.filter((r) => r.fase === fase);
            return (
              <section key={fase} aria-labelledby={`fase-${fase}`} className="min-w-0 rounded-2xl bg-line/45 p-2.5">
                <div className="mb-2.5 px-1.5 pt-1">
                  <h2 id={`fase-${fase}`} className="flex items-baseline justify-between text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                    {ROTULO_FASE[fase]}
                    <span className="text-xs font-medium normal-case tracking-normal text-ink-muted">{da.length}</span>
                  </h2>
                  <p className="text-[11.5px] text-ink-muted">{DESCRICAO_FASE[fase]}</p>
                </div>
                {da.length === 0 ? (
                  <p className="px-1.5 pb-1 text-xs text-ink-muted">Nenhum trabalho.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {da.map((r) => (
                      <li key={r.id}>
                        <Link
                          href={`/cientifico/trabalhos/${r.id}`}
                          className={`block rounded-xl border bg-surface px-3 py-2.5 shadow-card hover:border-ink-muted/40 ${
                            r.atrasado ? "border-danger/40 shadow-[inset_3px_0_0_var(--atlas-danger)]" : "border-line"
                          }`}
                        >
                          <span className="block text-[13px] font-semibold leading-snug text-navy">{r.titulo}</span>
                          <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-ink-muted">
                            {r.anoResponsavel && <EtiquetaAno ano={r.anoResponsavel as AnoResidencia} />}
                            {r.responsavel ? nomeCurto(r.responsavel) : "Sem responsável"} · {r.situacao === "ACTIVE" ? ROTULO_ETAPA[r.etapaAtual] : ROTULO_SITUACAO[r.situacao]}
                          </span>
                          <span className="mt-1 block">
                            <Prazo r={r} hoje={hoje} compacto />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <ul className="grid gap-3">
          {projetos.map((r) => (
            <li key={r.id}>
              <Link
                href={`/cientifico/trabalhos/${r.id}`}
                className="grid gap-x-6 gap-y-3 rounded-2xl border border-line bg-surface p-5 shadow-card hover:border-ink-muted/40 md:grid-cols-[minmax(0,1fr)_14rem]"
              >
                <div className="min-w-0">
                  <h2 className="break-words text-[15px] font-semibold text-navy">{r.titulo}</h2>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-ink-muted">
                    <span>{tipoDe(r)}</span>
                    {r.responsavel && (
                      <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                        {r.anoResponsavel && <EtiquetaAno ano={r.anoResponsavel as AnoResidencia} />}
                        {r.responsavel}
                      </span>
                    )}
                    {r.orientador && <span>Orientador: {r.orientador}</span>}
                    {r.euParticipo && <span className="rounded bg-active px-1.5 text-[11px] font-semibold text-petrol-text">Você participa</span>}
                  </p>
                  <div className="mt-3">
                    <MiniLinha passos={r.passos} />
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 md:items-end md:text-right">
                  <SeloEtapa r={r} />
                  <Prazo r={r} hoje={hoje} />
                  {r.fase !== "ENCERRADO" && (
                    <span className="text-[11.5px] text-ink-muted">
                      etapa {r.etapaNumero} de {ETAPAS.length}
                    </span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
