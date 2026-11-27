import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { formatarData } from "@/lib/datas";
import { ehPerfil, ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { AcoesUsuario } from "./acoes-usuario";

export const metadata: Metadata = { title: "Usuários" };

const PERFIS = [
  { v: "", r: "Todos" },
  { v: "COORDINATOR", r: "Coordenação" },
  { v: "PRECEPTOR", r: "Preceptores" },
  { v: "RESIDENT", r: "Residentes" },
] as const;
const SITUACOES = [
  { v: "", r: "Todas as situações" },
  { v: "ativas", r: "Ativas" },
  { v: "primeiro", r: "Aguardam o primeiro acesso" },
  { v: "inativas", r: "Inativas" },
] as const;
const GRUPO: Record<string, string> = { COORDINATOR: "Coordenação", PRECEPTOR: "Preceptores", RESIDENT: "Residentes" };
const COR_AVATAR: Record<string, string> = {
  COORDINATOR: "bg-navy text-white",
  PRECEPTOR: "bg-petrol text-white",
  RESIDENT: "bg-active text-petrol-text",
};

const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .filter((x) => !/^\d+$/.test(x) && !/^R\d$/.test(x))
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();

export default async function Usuarios({ searchParams }: PageProps<"/admin/usuarios">) {
  const ator = await exigirPermissao("usuarios.gerenciar");
  const f = await searchParams;
  const busca = typeof f.q === "string" ? f.q.trim().slice(0, 80) : "";
  const perfil = PERFIS.find((p) => p.v === f.perfil)?.v ?? "";
  const situacao = SITUACOES.find((s) => s.v === f.situacao)?.v ?? "";

  const todos = await db.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      mustChangePassword: true,
      createdAt: true,
      residentProfile: { select: { year: true } },
    },
  });

  const ativos = todos.filter((u) => u.active);
  const conta = (role: string) => ativos.filter((u) => u.role === role).length;
  const porAno = (a: string) => ativos.filter((u) => u.residentProfile?.year === a).length;
  const aguardam = ativos.filter((u) => u.mustChangePassword).length;
  const inativas = todos.length - ativos.length;

  const termo = busca.toLocaleLowerCase("pt-BR");
  const usuarios = todos
    .filter((u) => !perfil || u.role === perfil)
    .filter((u) =>
      situacao === "ativas" ? u.active : situacao === "primeiro" ? u.active && u.mustChangePassword : situacao === "inativas" ? !u.active : true,
    )
    .filter((u) => !termo || u.name.toLocaleLowerCase("pt-BR").includes(termo) || u.email.toLocaleLowerCase("pt-BR").includes(termo))
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        (a.residentProfile?.year ?? "").localeCompare(b.residentProfile?.year ?? "") ||
        a.name.localeCompare(b.name, "pt-BR"),
    );
  const href = (mudar: Record<string, string>) => {
    const atual: Record<string, string> = { q: busca, perfil, situacao, ...mudar };
    const q = new URLSearchParams(Object.entries(atual).filter(([, v]) => v));
    return `/admin/usuarios${q.size ? `?${q}` : ""}`;
  };

  return (
    <>
      <CabecalhoPagina
        titulo="Usuários"
        descricao="Contas, perfis e acessos. Não há cadastro público: a coordenação cria as contas."
        acoes={
          <Link
            href="/admin/usuarios/novo"
            className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-navy/90"
          >
            <Plus size={16} aria-hidden="true" />
            Nova conta
          </Link>
        }
      />

      <dl className="mb-5 grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-surface shadow-card lg:grid-cols-4">
        <div className="flex flex-col-reverse border-b border-r border-line px-5 py-3.5 lg:border-b-0">
          <dt className="text-xs text-ink-muted">coordenação</dt>
          <dd className="text-2xl font-semibold tabular-nums tracking-tight text-navy">{conta("COORDINATOR")}</dd>
        </div>
        <div className="flex flex-col-reverse border-b border-line px-5 py-3.5 lg:border-b-0 lg:border-r">
          <dt className="text-xs text-ink-muted">preceptores</dt>
          <dd className="text-2xl font-semibold tabular-nums tracking-tight text-navy">{conta("PRECEPTOR")}</dd>
        </div>
        <div className="flex flex-col border-r border-line px-5 py-3.5">
          <dd className="text-2xl font-semibold tabular-nums tracking-tight text-navy">{conta("RESIDENT")}</dd>
          <dt className="text-xs text-ink-muted">residentes</dt>
          <dd className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary">
            {(["R1", "R2", "R3"] as const).map((a) => (
              <span key={a} className="inline-flex items-center gap-1">
                <EtiquetaAno ano={a} /> {porAno(a)}
              </span>
            ))}
          </dd>
        </div>
        <div className="flex flex-col px-5 py-3.5">
          <dd className={`text-2xl font-semibold tabular-nums tracking-tight ${aguardam ? "text-warning" : "text-navy"}`}>{aguardam}</dd>
          <dt className="text-xs text-ink-muted">aguardam o primeiro acesso</dt>
          <dd className="mt-1 text-xs text-ink-secondary">
            {inativas} inativa{inativas === 1 ? "" : "s"}
          </dd>
        </div>
      </dl>

      <section aria-label="Contas" className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <form action="/admin/usuarios" role="search" className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3">
              {perfil && <input type="hidden" name="perfil" value={perfil} />}
              {situacao && <input type="hidden" name="situacao" value={situacao} />}
              <Search size={15} className="text-ink-muted" aria-hidden="true" />
              <label htmlFor="busca-usuario" className="sr-only">Buscar por nome ou e-mail</label>
              <input
                id="busca-usuario"
                name="q"
                type="search"
                defaultValue={busca}
                placeholder="Buscar por nome ou e-mail"
                className="w-52 bg-transparent py-1.5 text-sm text-ink outline-none placeholder:text-ink-muted"
              />
            </form>
            <nav aria-label="Perfil" className="inline-flex rounded-xl bg-line/70 p-1 text-[13px]">
              {PERFIS.map((p) => (
                <Link
                  key={p.r}
                  href={href({ perfil: p.v })}
                  aria-current={p.v === perfil ? "page" : undefined}
                  className={`rounded-lg px-3 py-1 font-medium ${p.v === perfil ? "bg-surface text-navy shadow-sm" : "text-ink-secondary hover:text-navy"}`}
                >
                  {p.r}
                </Link>
              ))}
            </nav>
          </div>
          <nav aria-label="Situação" className="flex flex-wrap gap-1.5 text-[13px]">
            {SITUACOES.map((s) => (
              <Link
                key={s.r}
                href={href({ situacao: s.v })}
                aria-current={s.v === situacao ? "page" : undefined}
                className={`rounded-full border px-3 py-1 font-medium ${
                  s.v === situacao ? "border-petrol bg-active text-petrol-text" : "border-line text-ink-secondary hover:bg-bg"
                }`}
              >
                {s.v === "" ? "Todas" : s.r}
              </Link>
            ))}
          </nav>
        </div>

        {usuarios.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-ink-muted">Nenhuma conta com esses filtros.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] border-collapse text-left text-[13px]">
              <caption className="sr-only">Lista de usuários</caption>
              <thead className="bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th scope="col" className="border-b border-line px-5 py-2.5 font-semibold">Pessoa</th>
                  <th scope="col" className="border-b border-line px-5 py-2.5 font-semibold">Perfil</th>
                  <th scope="col" className="border-b border-line px-5 py-2.5 font-semibold">Situação</th>
                  <th scope="col" className="border-b border-line px-5 py-2.5 font-semibold">Conta criada</th>
                  <th scope="col" className="border-b border-line px-5 py-2.5"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              {(["COORDINATOR", "PRECEPTOR", "RESIDENT"] as const).map((role) => {
                const doGrupo = usuarios.filter((u) => u.role === role);
                if (doGrupo.length === 0) return null;
                return (
                  <tbody key={role}>
                    <tr>
                      <th colSpan={5} scope="colgroup" className="border-b border-line bg-bg px-5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                        {GRUPO[role]} · {doGrupo.length}
                      </th>
                    </tr>
                    {doGrupo.map((u) => (
                      <tr key={u.id} className="align-middle [&>td]:border-b [&>td]:border-line">
                        <td className="px-5 py-2.5">
                          <span className="flex items-center gap-3">
                            <span
                              aria-hidden="true"
                              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-bold ${COR_AVATAR[u.role] ?? "bg-bg text-ink"} ${u.active ? "" : "opacity-50"}`}
                            >
                              {iniciais(u.name)}
                            </span>
                            <span className="min-w-0">
                              <span className={`block font-semibold ${u.active ? "text-navy" : "text-ink-muted"}`}>{u.name}</span>
                              <span className="block text-xs text-ink-muted">{u.email}</span>
                            </span>
                          </span>
                        </td>
                        <td className="px-5 py-2.5 text-ink-secondary">
                          <span className="inline-flex items-center gap-1.5">
                            {u.residentProfile && <EtiquetaAno ano={u.residentProfile.year} />}
                            {ehPerfil(u.role) ? ROTULO_PERFIL[u.role] : u.role}
                          </span>
                        </td>
                        <td className="px-5 py-2.5">
                          {!u.active ? (
                            <span className="rounded-full bg-bg px-2.5 py-0.5 text-[11.5px] font-semibold text-ink-muted ring-1 ring-inset ring-line">Desativada</span>
                          ) : u.mustChangePassword ? (
                            <span className="rounded-full bg-warning/10 px-2.5 py-0.5 text-[11.5px] font-semibold text-warning">Aguardando primeiro acesso</span>
                          ) : (
                            <span className="rounded-full bg-success/10 px-2.5 py-0.5 text-[11.5px] font-semibold text-success">Ativa</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-2.5 tabular-nums text-ink-secondary">{formatarData(u.createdAt)}</td>
                        <td className="px-5 py-2.5 text-right">
                          <AcoesUsuario usuarioId={u.id} ativo={u.active} ehVoce={u.id === ator.id} nome={u.name} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                );
              })}
            </table>
          </div>
        )}
      </section>
    </>
  );
}
