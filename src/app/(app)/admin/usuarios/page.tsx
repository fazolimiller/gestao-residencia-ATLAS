import type { Metadata } from "next";
import { Avatar } from "@/components/ui/avatar";
import { fotoGoogleValida } from "@/lib/perfil";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { PROVEDOR_GOOGLE } from "@/lib/auth/google";
import { formatarData, hojeBrasil, isoParaBr } from "@/lib/datas";
import { liberacaoAtiva } from "@/lib/escala/liberacao";
import { ehPerfil, ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { AcoesUsuario } from "./acoes-usuario";
import { MatrizesEscala } from "./matrizes";
import { ciclosParaMatrizes } from "@/lib/matrizes";
import { cicloDaData } from "@/lib/virada-ano";
import { Segmentado } from "@/components/ui/segmentado";
import { FaixaNumeros } from "@/components/ui/faixa-numeros";

export const metadata: Metadata = { title: "Usuários" };

const PERFIS = [
  { v: "", r: "Todos" },
  { v: "COORDINATOR", r: "Coordenação" },
  { v: "PRECEPTOR", r: "Preceptores" },
  { v: "RESIDENT", r: "Residentes" },
  { v: "GRADUATE", r: "Egressos" },
] as const;
const SITUACOES = [
  { v: "", r: "Todas as situações" },
  { v: "ativas", r: "Ativas" },
  { v: "primeiro", r: "Aguardam o primeiro acesso" },
  { v: "inativas", r: "Inativas" },
] as const;
const GRUPO: Record<string, string> = { COORDINATOR: "Coordenação", PRECEPTOR: "Preceptores", RESIDENT: "Residentes", GRADUATE: "Egressos" };
const COR_AVATAR: Record<string, string> = {
  COORDINATOR: "bg-navy text-white",
  PRECEPTOR: "bg-petrol text-white",
  RESIDENT: "bg-active text-petrol-text",
  GRADUATE: "bg-bg text-ink-secondary ring-1 ring-inset ring-line",
};


export default async function Usuarios({ searchParams }: PageProps<"/admin/usuarios">) {
  const ator = await exigirPermissao("usuarios.gerenciar");
  const f = await searchParams;
  const busca = typeof f.q === "string" ? f.q.trim().slice(0, 80) : "";
  const perfil = PERFIS.find((p) => p.v === f.perfil)?.v ?? "";
  const situacao = SITUACOES.find((s) => s.v === f.situacao)?.v ?? "";

  const matrizesDb = await db.user.findMany({
    where: { role: "PLACEHOLDER" },
    select: {
      id: true,
      name: true,
      residentProfile: {
        select: { startDate: true, _count: { select: { rotations: true, shiftAssignments: true, dailyAssignments: true, leaves: true } } },
      },
    },
  });
  const matrizes = matrizesDb
    .map((m) => {
      const c = m.residentProfile?._count;
      return {
        id: m.id,
        nome: m.name,
        ciclo: cicloDaData((m.residentProfile?.startDate ?? new Date()).toISOString().slice(0, 10)),
        itens: c ? c.rotations + c.shiftAssignments + c.dailyAssignments + c.leaves : 0,
      };
    })
    .sort((a, b) => a.ciclo - b.ciclo || a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));

  // As matrizes de escala (vagas sem nome) ficam na seção própria, fora da lista de contas.
  const todos = await db.user.findMany({
    where: { role: { not: "PLACEHOLDER" } },
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      mustChangePassword: true,
      createdAt: true,
      image: true,
      residentProfile: { select: { year: true, scheduleEditorUntil: true } },
      accounts: { select: { providerId: true } },
      // Conta "Só Google" não troca senha: o primeiro acesso termina quando aceita o termo.
      termAcceptances: { select: { id: true }, take: 1 },
    },
  });
  // Liberação em vigor para editar a Escala do mês (aaaa-mm-dd), só de residentes ativos.
  const hoje = hojeBrasil();
  const liberadoAte = (u: (typeof todos)[number]) => {
    const ate = u.residentProfile?.scheduleEditorUntil ? u.residentProfile.scheduleEditorUntil.toISOString().slice(0, 10) : null;
    return u.active && u.role === "RESIDENT" && liberacaoAtiva(ate, hoje) ? ate : null;
  };
  const aguardaPrimeiroAcesso = (u: (typeof todos)[number]) => u.mustChangePassword || u.termAcceptances.length === 0;
  const temGoogle = (u: (typeof todos)[number]) => u.accounts.some((a) => a.providerId === PROVEDOR_GOOGLE);
  const temSenha = (u: (typeof todos)[number]) => u.accounts.some((a) => a.providerId === "credential");

  const ativos = todos.filter((u) => u.active);
  const conta = (role: string) => ativos.filter((u) => u.role === role).length;
  const porAno = (a: string) => ativos.filter((u) => u.role === "RESIDENT" && u.residentProfile?.year === a).length;
  const aguardam = ativos.filter(aguardaPrimeiroAcesso).length;
  const inativas = todos.length - ativos.length;

  const termo = busca.toLocaleLowerCase("pt-BR");
  const usuarios = todos
    .filter((u) => !perfil || u.role === perfil)
    .filter((u) =>
      situacao === "ativas" ? u.active : situacao === "primeiro" ? u.active && aguardaPrimeiroAcesso(u) : situacao === "inativas" ? !u.active : true,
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
          <>
            <a
              href="#matrizes"
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-medium text-navy hover:border-ink-muted/40"
            >
              Matrizes de escala{matrizes.length > 0 ? ` (${matrizes.length})` : ""}
            </a>
            <Link
            href="/admin/usuarios/novo"
            className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-navy/90"
          >
            <Plus size={16} aria-hidden="true" />
            Nova conta
          </Link>
          </>
        }
      />

      <FaixaNumeros
        colunas={4}
        itens={[
          { rotulo: "coordenação", valor: conta("COORDINATOR") },
          { rotulo: "preceptores", valor: conta("PRECEPTOR") },
          {
            rotulo: "residentes",
            valor: conta("RESIDENT"),
            extra: (
              <span className="flex flex-wrap items-center gap-1.5">
                {(["R1", "R2", "R3", "E"] as const).map((a) => (
                  <span key={a} className="inline-flex items-center gap-1">
                    <EtiquetaAno ano={a} /> {porAno(a)}
                  </span>
                ))}
              </span>
            ),
          },
          {
            rotulo: "aguardam o primeiro acesso",
            valor: aguardam,
            tom: aguardam ? "atencao" : "normal",
            extra: `${inativas} inativa${inativas === 1 ? "" : "s"}`,
          },
        ]}
      />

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
            <Segmentado rotulo="Perfil" opcoes={PERFIS.map((p) => ({ chave: p.r, href: href({ perfil: p.v }), rotulo: p.r, ativo: p.v === perfil }))} />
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
              {(["COORDINATOR", "PRECEPTOR", "RESIDENT", "GRADUATE"] as const).map((role) => {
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
                            <span className={u.active ? "" : "opacity-50"}>
                              <Avatar
                                nome={u.name}
                                foto={fotoGoogleValida(u.image) ? u.image : null}
                                tamanho={32}
                                className={`font-bold ${COR_AVATAR[u.role] ?? "bg-bg text-ink"}`}
                              />
                            </span>
                            <span className="min-w-0">
                              <Link
                                href={`/admin/usuarios/${u.id}`}
                                className={`block font-semibold hover:underline ${u.active ? "text-navy" : "text-ink-muted"}`}
                              >
                                {u.name}
                              </Link>
                              <span className="block text-xs text-ink-muted">
                                {u.email}
                                {(temGoogle(u) || !temSenha(u)) && (
                                  <span title={temSenha(u) ? "Entra também com o Google" : "Entra só com o Google, sem senha no Atlas"} className="ml-1.5 rounded-full bg-bg px-1.5 py-px text-[10.5px] font-semibold text-ink-secondary ring-1 ring-inset ring-line">
                                    {temSenha(u) ? "Google" : "Só Google"}
                                  </span>
                                )}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="px-5 py-2.5 text-ink-secondary">
                          <span className="inline-flex items-center gap-1.5">
                            {u.residentProfile && u.role === "RESIDENT" && <EtiquetaAno ano={u.residentProfile.year} />}
                            {ehPerfil(u.role) ? ROTULO_PERFIL[u.role] : u.role}
                          </span>
                          {liberadoAte(u) && (
                            <span className="mt-1 block w-fit rounded-full bg-active px-2 py-px text-[10.5px] font-semibold text-petrol-text ring-1 ring-inset ring-petrol/30">
                              Edita a escala até {isoParaBr(liberadoAte(u)!).slice(0, 5)}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-2.5">
                          {!u.active ? (
                            <span className="rounded-full bg-bg px-2.5 py-0.5 text-[11.5px] font-semibold text-ink-muted ring-1 ring-inset ring-line">Desativada</span>
                          ) : aguardaPrimeiroAcesso(u) ? (
                            <span className="rounded-full bg-warning/10 px-2.5 py-0.5 text-[11.5px] font-semibold text-warning">Aguardando primeiro acesso</span>
                          ) : (
                            <span className="rounded-full bg-success/10 px-2.5 py-0.5 text-[11.5px] font-semibold text-success">Ativa</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-2.5 tabular-nums text-ink-secondary">{formatarData(u.createdAt)}</td>
                        <td className="px-5 py-2.5 text-right">
                          <AcoesUsuario
                            usuarioId={u.id}
                            ativo={u.active}
                            ehVoce={u.id === ator.id}
                            nome={u.name}
                            situacao={
                              u.residentProfile && (u.role === "RESIDENT" || u.role === "GRADUATE")
                                ? u.role === "GRADUATE"
                                  ? "EGRESSO"
                                  : u.residentProfile.year
                                : undefined
                            }
                            liberacaoEscala={u.active && u.role === "RESIDENT" ? { ate: liberadoAte(u) } : undefined}
                          />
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

      <MatrizesEscala matrizes={matrizes} ciclos={ciclosParaMatrizes(cicloDaData(hoje))} />
    </>
  );
}
