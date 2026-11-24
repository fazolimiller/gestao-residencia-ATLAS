"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Logo, LogoSimbolo } from "./logo";
import { Sino, type ItemNotificacao } from "./sino";
import { ITENS_MENU, type ItemMenu } from "./menu-itens";
import { sair } from "@/server/auth-acoes";
import { ROTULO_PERFIL, type Perfil } from "@/lib/rbac/permissoes";

function ativo(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/** Só esconde itens na interface; o acesso real é barrado no servidor. */
function filtrarMenu(perfil: Perfil): ItemMenu[] {
  const coordenacao = perfil === "COORDINATOR";
  return ITENS_MENU.filter((i) => coordenacao || !i.admin).map((i) => ({
    ...i,
    subitens: i.subitens?.filter((s) => coordenacao || !s.admin),
  }));
}

export function AppShell({
  children,
  usuario,
  notificacoes,
}: {
  children: React.ReactNode;
  usuario: { nome: string; perfil: Perfil };
  notificacoes: { itens: ItemNotificacao[]; naoLidas: number };
}) {
  const pathname = usePathname();
  const [recolhido, setRecolhido] = useState(false);
  const [abertoMobile, setAbertoMobile] = useState(false);
  const itens = filtrarMenu(usuario.perfil);

  const rodape = (
    <div className="border-t border-line p-3">
      <div className={`px-3 pb-2 ${recolhido ? "lg:hidden" : ""}`}>
        <p className="truncate text-sm font-medium text-navy">{usuario.nome}</p>
        <p className="text-xs text-ink-muted">{ROTULO_PERFIL[usuario.perfil]}</p>
      </div>
      <form action={sair}>
        <button
          type="submit"
          title={recolhido ? "Sair" : undefined}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm text-ink-secondary hover:bg-bg"
        >
          <LogOut size={20} strokeWidth={1.5} aria-hidden="true" />
          <span className={recolhido ? "lg:sr-only" : ""}>Sair</span>
        </button>
      </form>
    </div>
  );

  const menu = (
    <nav aria-label="Principal" className="flex flex-col gap-1 p-3">
      {itens.map((item) => {
        const { href, rotulo, icone: Icone, subitens, emBreve } = item;
        const atual = ativo(pathname, href);

        if (emBreve) {
          return (
            <span
              key={href}
              aria-disabled="true"
              title={recolhido ? `${rotulo} (em breve)` : undefined}
              className="flex cursor-not-allowed items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-ink-muted"
            >
              <Icone size={20} strokeWidth={1.5} aria-hidden="true" />
              <span className={recolhido ? "lg:sr-only" : ""}>{rotulo}</span>
              <span
                className={`ml-auto rounded-full bg-bg px-2 py-0.5 text-[11px] font-semibold ${
                  recolhido ? "lg:hidden" : ""
                }`}
              >
                Em breve
              </span>
            </span>
          );
        }

        return (
          <div key={href}>
            <Link
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              title={recolhido ? rotulo : undefined}
              onClick={() => setAbertoMobile(false)}
              className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium ${
                atual && !subitens
                  ? "bg-active text-petrol-text"
                  : atual
                    ? "text-petrol-text"
                    : "text-ink-secondary hover:bg-bg"
              }`}
            >
              <Icone size={20} strokeWidth={1.5} aria-hidden="true" />
              <span className={recolhido ? "lg:sr-only" : ""}>{rotulo}</span>
            </Link>
            {subitens && (
              <ul
                className={`ml-5 mt-1 flex flex-col gap-0.5 border-l border-line pl-3 ${
                  recolhido ? "lg:hidden" : ""
                }`}
              >
                {subitens.map(({ href: h, rotulo: r, icone: Sub }) => {
                  const subAtual = ativo(pathname, h);
                  return (
                    <li key={h}>
                      <Link
                        href={h}
                        aria-current={subAtual ? "page" : undefined}
                        onClick={() => setAbertoMobile(false)}
                        className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm ${
                          subAtual
                            ? "bg-active font-medium text-petrol-text"
                            : "text-ink-secondary hover:bg-bg"
                        }`}
                      >
                        <Sub size={16} strokeWidth={1.5} aria-hidden="true" />
                        {r}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-navy focus:px-3 focus:py-2 focus:text-white"
      >
        Ir para o conteúdo
      </a>

      {/* Barra superior (celular) */}
      <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 lg:hidden">
        <Logo />
        <div className="flex items-center gap-2">
          <Sino itens={notificacoes.itens} naoLidas={notificacoes.naoLidas} />
          <button
            type="button"
            aria-label="Abrir menu"
            aria-expanded={abertoMobile}
            onClick={() => setAbertoMobile(true)}
            className="rounded-md p-2 text-navy hover:bg-bg"
          >
            <Menu aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Menu em gaveta (celular) */}
      {abertoMobile && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Fechar menu"
            className="absolute inset-0 bg-navy/40"
            onClick={() => setAbertoMobile(false)}
          />
          <aside className="relative h-full w-72 max-w-[85%] bg-surface shadow-lg">
            <div className="flex items-center justify-between border-b border-line p-4">
              <Logo />
              <button
                type="button"
                aria-label="Fechar menu"
                onClick={() => setAbertoMobile(false)}
                className="rounded-md p-2 text-navy hover:bg-bg"
              >
                <X aria-hidden="true" />
              </button>
            </div>
            {menu}
            {rodape}
          </aside>
        </div>
      )}

      {/* Menu lateral (computador) */}
      <aside
        className={`hidden shrink-0 border-r border-line bg-surface lg:block ${
          recolhido ? "w-20" : "w-64"
        }`}
      >
        <div className="sticky top-0">
          <div
            className={`flex items-center border-b border-line p-4 ${
              recolhido ? "justify-center" : "justify-between"
            }`}
          >
            {recolhido ? <LogoSimbolo /> : <Logo />}
          </div>
          {menu}
          {rodape}
          <div className="p-3">
            <button
              type="button"
              onClick={() => setRecolhido((v) => !v)}
              aria-label={recolhido ? "Expandir menu" : "Recolher menu"}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm text-ink-muted hover:bg-bg"
            >
              {recolhido ? (
                <PanelLeftOpen size={20} strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <>
                  <PanelLeftClose size={20} strokeWidth={1.5} aria-hidden="true" />
                  Recolher
                </>
              )}
            </button>
          </div>
        </div>
      </aside>

      <main id="conteudo" className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <div className="mb-4 hidden justify-end lg:flex">
          <Sino itens={notificacoes.itens} naoLidas={notificacoes.naoLidas} />
        </div>
        {children}
      </main>
    </div>
  );
}
