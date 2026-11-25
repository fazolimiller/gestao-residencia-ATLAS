import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Plus } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { contagensDeTrabalhos, listarProjetos, type FiltroTrabalhos, type ResumoProjeto } from "@/lib/cientifico/consultas";
import { hojeDia } from "@/lib/datas";
import { ROTULO_ETAPA, ROTULO_SITUACAO, ROTULO_TIPO_ESTUDO, type TipoEstudo } from "@/lib/cientifico/regras";
import { formatarDiaCalendario } from "@/lib/datas";

export const metadata: Metadata = { title: "Trabalhos científicos" };

const FILTROS: FiltroTrabalhos[] = ["todos", "meus", "atrasados", "concluidos"];
const ROTULO_FILTRO: Record<FiltroTrabalhos, string> = {
  todos: "Todos",
  meus: "Meus trabalhos",
  atrasados: "Atrasados",
  concluidos: "Concluídos",
};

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

export default async function Trabalhos({ searchParams }: PageProps<"/cientifico/trabalhos">) {
  const usuario = await exigirPermissao("cientifico.ver");
  const p = await searchParams;
  const filtro = FILTROS.find((f) => f === p.f) ?? "todos";
  const busca = typeof p.q === "string" ? p.q.slice(0, 100) : "";
  const hoje = hojeDia();

  const [projetos, contagens] = await Promise.all([
    listarProjetos({ usuarioId: usuario.id, filtro, busca, hoje }),
    contagensDeTrabalhos(usuario.id, hoje),
  ]);

  return (
    <>
      <CabecalhoPagina
        titulo="Trabalhos"
        descricao="Projetos científicos da residência: TCC, artigos e apresentações. Todos veem todos os trabalhos; só quem participa edita."
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filtrar trabalhos" className="flex flex-wrap gap-2">
          {FILTROS.map((f) => (
            <Link
              key={f}
              href={`/cientifico/trabalhos?f=${f}${busca ? `&q=${encodeURIComponent(busca)}` : ""}`}
              aria-current={filtro === f ? "true" : undefined}
              className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm font-medium ${
                filtro === f ? "border-petrol bg-active font-semibold text-petrol-text" : "border-line bg-surface text-ink-secondary hover:bg-bg"
              }`}
            >
              {ROTULO_FILTRO[f]} ({contagens[f]})
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <form action="/cientifico/trabalhos" role="search" className="flex items-center gap-2">
            <input type="hidden" name="f" value={filtro} />
            <label htmlFor="busca" className="sr-only">
              Buscar pelo título
            </label>
            <input
              id="busca"
              name="q"
              type="search"
              defaultValue={busca}
              placeholder="Buscar pelo título"
              className="w-56 rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted"
            />
            <button type="submit" className="min-h-9 rounded-xl border border-navy px-3.5 text-sm font-medium text-navy hover:bg-bg">
              Buscar
            </button>
          </form>
          <Link
            href="/cientifico/trabalhos/novo"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-semibold text-white shadow-card hover:bg-navy/90 hover:shadow-realce"
          >
            <Plus size={16} aria-hidden="true" />
            Novo trabalho
          </Link>
        </div>
      </div>

      {projetos.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-sm text-ink-secondary shadow-card">
          {busca || filtro !== "todos" ? "Nenhum trabalho encontrado com esse filtro." : "Nenhum trabalho cadastrado ainda. Crie o primeiro em “Novo trabalho”."}
        </p>
      ) : (
        <ul className="grid gap-3">
          {projetos.map((r) => (
            <li key={r.id}>
              <Link
                href={`/cientifico/trabalhos/${r.id}`}
                className="block rounded-2xl border border-line bg-surface p-5 shadow-card hover:-translate-y-0.5 hover:shadow-realce"
              >
                <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-[15px] font-semibold text-navy">{r.titulo}</h2>
                    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] text-ink-muted">
                      <span>{r.tipo === "OTHER" && r.tipoOutro ? r.tipoOutro : ROTULO_TIPO_ESTUDO[r.tipo as TipoEstudo]}</span>
                      {r.responsavel && <span>Responsável: {r.responsavel}</span>}
                      {r.orientador && <span>Orientador: {r.orientador}</span>}
                      {r.euParticipo && <span className="font-medium text-petrol-text">Você participa</span>}
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        r.atrasado ? "bg-danger/10 text-danger" : r.situacao !== "ACTIVE" ? "bg-bg text-ink-muted" : "bg-active text-petrol-text"
                      }`}
                    >
                      {r.atrasado && <AlertTriangle size={13} aria-hidden="true" />}
                      {r.situacao !== "ACTIVE" ? ROTULO_SITUACAO[r.situacao] : ROTULO_ETAPA[r.etapaAtual]}
                      {r.atrasado && " · atrasado"}
                    </span>
                    <p className="mt-1 text-xs text-ink-muted">
                      {r.prazo ? `Prazo ${formatarDiaCalendario(r.prazo)}` : "Sem prazo definido"}
                    </p>
                  </div>
                </div>
                <div className="mt-3">
                  <MiniLinha passos={r.passos} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
