"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Logo, LogoSimbolo } from "./logo";
import { ITENS_MENU } from "./menu-itens";

function ativo(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [recolhido, setRecolhido] = useState(false);
  const [abertoMobile, setAbertoMobile] = useState(false);

  const menu = (
    <nav aria-label="Principal" className="flex flex-col gap-1 p-3">
      {ITENS_MENU.map(({ href, rotulo, icone: Icone }) => {
        const atual = ativo(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={atual ? "page" : undefined}
            title={recolhido ? rotulo : undefined}
            onClick={() => setAbertoMobile(false)}
            className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium ${
              atual
                ? "bg-active text-petrol"
                : "text-ink-secondary hover:bg-bg"
            }`}
          >
            <Icone size={20} strokeWidth={1.5} aria-hidden="true" />
            <span className={recolhido ? "lg:sr-only" : ""}>{rotulo}</span>
          </Link>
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
        <button
          type="button"
          aria-label="Abrir menu"
          aria-expanded={abertoMobile}
          onClick={() => setAbertoMobile(true)}
          className="rounded-md p-2 text-navy hover:bg-bg"
        >
          <Menu aria-hidden="true" />
        </button>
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
        {children}
      </main>
    </div>
  );
}
