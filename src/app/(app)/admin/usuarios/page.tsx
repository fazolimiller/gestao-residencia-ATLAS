import type { Metadata } from "next";
import Link from "next/link";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { ehPerfil, ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { AcoesUsuario } from "./acoes-usuario";

export const metadata: Metadata = { title: "Usuários" };

export default async function Usuarios() {
  const ator = await exigirPermissao("usuarios.gerenciar");

  const usuarios = await db.user.findMany({
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      mustChangePassword: true,
      residentProfile: { select: { year: true } },
    },
  });

  return (
    <>
      <CabecalhoPagina titulo="Usuários" descricao="Contas, perfis e acessos. Não há cadastro público." />
      <div className="mb-4">
        <Link
          href="/admin/usuarios/novo"
          className="inline-block rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy/90"
        >
          Nova conta
        </Link>
      </div>
      <div className="relative overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
        <table className="w-full min-w-[640px] text-left text-sm">
          <caption className="sr-only">Lista de usuários</caption>
          <thead className="border-b border-line text-ink-secondary">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Nome</th>
              <th scope="col" className="px-4 py-3 font-medium">Perfil</th>
              <th scope="col" className="px-4 py-3 font-medium">Situação</th>
              <th scope="col" className="px-4 py-3 font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3">
                  <div className="font-medium text-navy">{u.name}</div>
                  <div className="text-xs text-ink-muted">{u.email}</div>
                </td>
                <td className="px-4 py-3 text-ink-secondary">
                  {ehPerfil(u.role) ? ROTULO_PERFIL[u.role] : u.role}
                  {u.residentProfile ? ` · ${u.residentProfile.year}` : ""}
                </td>
                <td className="px-4 py-3">
                  <span className={u.active ? "text-success" : "text-danger"}>
                    {u.active ? "Ativa" : "Desativada"}
                  </span>
                  {u.mustChangePassword && (
                    <div className="text-xs text-ink-muted">Aguardando primeiro acesso</div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <AcoesUsuario usuarioId={u.id} ativo={u.active} ehVoce={u.id === ator.id} nome={u.name} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
