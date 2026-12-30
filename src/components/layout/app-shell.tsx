"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { ChevronDown, ExternalLink, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Logo, LogoSimbolo } from "./logo";
import { Avatar } from "@/components/ui/avatar";
import { Sino, type ItemNotificacao, type PendenciaSino } from "./sino";
import { ITENS_MENU, type ItemMenu } from "./menu-itens";
import { sair } from "@/server/auth-acoes";
import { podeFazer, rotaPermitidaAoEgresso, ROTULO_PERFIL, type Perfil } from "@/lib/rbac/permissoes";
import { COPYRIGHT } from "@/lib/marca";

const CHAVE_GRUPOS = "atlas.menu.grupos";

// Estado dos grupos do menu: lido do navegador, com cópia em memória caso o armazenamento esteja bloqueado.
let gruposEmMemoria: string | null = null;
const ouvintes = new Set<() => void>();

function lerGrupos(): string {
  if (gruposEmMemoria === null) {
    try {
      gruposEmMemoria = window.localStorage.getItem(CHAVE_GRUPOS) ?? "{}";
    } catch {
      gruposEmMemoria = "{}";
    }
  }
  return gruposEmMemoria;
}

function gravarGrupos(valor: string) {
  gruposEmMemoria = valor;
  try {
    window.localStorage.setItem(CHAVE_GRUPOS, valor);
  } catch {
    // Sem armazenamento: vale só nesta página.
  }
  ouvintes.forEach((avisar) => avisar());
}

function assinarGrupos(avisar: () => void) {
  ouvintes.add(avisar);
  return () => {
    ouvintes.delete(avisar);
  };
}

function ativo(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/** Só esconde itens na interface; o acesso real é barrado no servidor. */
function filtrarMenu(perfil: Perfil): ItemMenu[] {
  if (perfil === "GRADUATE") {
    // Egresso: Início, Científico › Trabalhos (e o link externo TCIsim) e Desempenho › Histórico.
    return ITENS_MENU.map((i) => ({ ...i, subitens: i.subitens?.filter((s) => s.externo || rotaPermitidaAoEgresso(s.href)) })).filter(
      (i) => (i.subitens ? i.subitens.length > 0 : rotaPermitidaAoEgresso(i.href)),
    );
  }
  const coordenacao = perfil === "COORDINATOR";
  const visivel = (i: Omit<ItemMenu, "subitens">) =>
    (coordenacao || !i.admin) && (!i.acoes || i.acoes.some((a) => podeFazer(perfil, a)));
  return ITENS_MENU.filter(visivel).map((i) => ({
    ...i,
    subitens: i.subitens?.filter(visivel),
  }));
}

/** O logo do Atlas leva ao Início. */
function LinkInicio({ children, aoClicar }: { children: React.ReactNode; aoClicar?: () => void }) {
  return (
    <Link href="/" onClick={aoClicar} aria-label="Atlas: voltar à página inicial" className="rounded-lg">
      {children}
    </Link>
  );
}

/** Indicador lateral do item ativo (uma barrinha petróleo). */
const INDICADOR =
  "relative before:absolute before:left-0 before:top-2.5 before:bottom-2.5 before:w-[3px] before:rounded-full before:bg-petrol";

export function AppShell({
  children,
  usuario,
  notificacoes,
  contadores = {},
}: {
  children: React.ReactNode;
  usuario: { nome: string; perfil: Perfil; foto: string | null };
  notificacoes: { itens: ItemNotificacao[]; naoLidas: number; pendencias: PendenciaSino[] };
  /** Pendências por item do menu (href → quantidade), mostradas como um contador ao lado do nome. */
  contadores?: Record<string, number>;
}) {
  const pathname = usePathname();
  const [recolhido, setRecolhido] = useState(false);
  const [abertoMobile, setAbertoMobile] = useState(false);
  const itens = filtrarMenu(usuario.perfil);

  // Escolha do usuário para cada grupo (lembrada neste navegador). Sem escolha, o grupo começa
  // recolhido, salvo se a página atual estiver dentro dele.
  const guardado = useSyncExternalStore(assinarGrupos, lerGrupos, () => "{}");
  const preferencias = useMemo(() => JSON.parse(guardado) as Record<string, boolean>, [guardado]);

  function alternarGrupo(href: string, abrir: boolean) {
    gravarGrupos(JSON.stringify({ ...preferencias, [href]: abrir }));
  }

  const rodape = (
    <div className="border-t border-line/70 p-3">
      <Link
        href="/perfil"
        onClick={() => setAbertoMobile(false)}
        title={recolhido ? "Meu perfil" : undefined}
        aria-current={pathname === "/perfil" ? "page" : undefined}
        className={`flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-bg ${pathname === "/perfil" ? "bg-active" : ""} ${recolhido ? "lg:justify-center" : ""}`}
      >
        <Avatar nome={usuario.nome} foto={usuario.foto} />
        <div className={`min-w-0 flex-1 ${recolhido ? "lg:hidden" : ""}`}>
          <p className="truncate text-sm font-medium text-navy">{usuario.nome}</p>
          <p className="text-xs text-ink-muted">
            {ROTULO_PERFIL[usuario.perfil]} · <span className="text-petrol-text">Meu perfil</span>
          </p>
        </div>
      </Link>
      <form action={sair}>
        <button
          type="submit"
          title={recolhido ? "Sair" : undefined}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-secondary hover:bg-bg hover:text-navy"
        >
          <LogOut size={20} strokeWidth={1.5} aria-hidden="true" />
          <span className={recolhido ? "lg:sr-only" : ""}>Sair</span>
        </button>
      </form>
    </div>
  );

  function renderMenu(prefixo: string) {
    return (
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
                className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-muted"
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

          // Grupo com subitens: o título abre e fecha a lista, com transição de altura.
          if (subitens) {
            const aberto = preferencias[href] ?? subitens.some((sub) => ativo(pathname, sub.href));
            const pendenciasGrupo = subitens.reduce((soma, sub) => soma + (contadores[sub.href] ?? 0), 0);
            const idLista = `${prefixo}-submenu-${href.replace(/\W+/g, "-")}`;
            return (
              <div key={href}>
                <button
                  type="button"
                  aria-expanded={aberto}
                  aria-controls={idLista}
                  title={recolhido ? rotulo : undefined}
                  onClick={() => {
                    if (recolhido) {
                      // Com o menu recolhido (só ícones), clicar no grupo expande o menu já com o grupo aberto.
                      setRecolhido(false);
                      alternarGrupo(href, true);
                    } else {
                      alternarGrupo(href, !aberto);
                    }
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium hover:bg-bg ${
                    atual ? "text-petrol-text" : "text-ink-secondary"
                  }`}
                >
                  <span className="relative">
                    <Icone size={20} strokeWidth={1.5} aria-hidden="true" />
                    {pendenciasGrupo > 0 && (!aberto || recolhido) && (
                      <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-warning ring-2 ring-surface" aria-hidden="true" />
                    )}
                  </span>
                  <span className={recolhido ? "lg:sr-only" : ""}>
                    {rotulo}
                    {pendenciasGrupo > 0 && <span className="sr-only"> ({pendenciasGrupo} pendente{pendenciasGrupo > 1 ? "s" : ""})</span>}
                  </span>
                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                    className={`ml-auto shrink-0 transition-transform duration-300 ${aberto ? "" : "-rotate-90"} ${recolhido ? "lg:hidden" : ""}`}
                  />
                </button>
                <div
                  id={idLista}
                  inert={!aberto}
                  className={`grid transition-[grid-template-rows,visibility] duration-300 ease-suave ${
                    aberto ? "grid-rows-[1fr]" : "invisible grid-rows-[0fr]"
                  } ${recolhido ? "lg:hidden" : ""}`}
                >
                  <ul className="ml-5 flex min-h-0 flex-col gap-0.5 overflow-hidden border-l border-line pl-3">
                    {subitens.map(({ href: h, rotulo: r, icone: Sub, emBreve: subEmBreve, externo }) => {
                      const subAtual = ativo(pathname, h);
                      if (subEmBreve) {
                        return (
                          <li key={h} className="first:mt-1">
                            <span
                              aria-disabled="true"
                              className="flex cursor-not-allowed items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink-muted"
                            >
                              <Sub size={16} strokeWidth={1.5} aria-hidden="true" />
                              {r}
                              <span className="ml-auto shrink-0 whitespace-nowrap rounded-full bg-bg px-2 py-0.5 text-[11px] font-semibold">
                                Em breve
                              </span>
                            </span>
                          </li>
                        );
                      }
                      if (externo) {
                        return (
                          <li key={h} className="first:mt-1">
                            <a
                              href={h}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Simulador de anestesia alvo-controlada"
                              onClick={() => setAbertoMobile(false)}
                              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink-secondary hover:bg-bg hover:text-navy"
                            >
                              <Sub size={16} strokeWidth={1.5} aria-hidden="true" />
                              {r}
                              <ExternalLink size={13} className="ml-auto shrink-0 text-ink-muted" aria-hidden="true" />
                              <span className="sr-only"> (abre em outra aba)</span>
                            </a>
                          </li>
                        );
                      }
                      return (
                        <li key={h} className="first:mt-1">
                          <Link
                            href={h}
                            aria-current={subAtual ? "page" : undefined}
                            onClick={() => setAbertoMobile(false)}
                            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${
                              subAtual
                                ? "bg-active font-medium text-petrol-text"
                                : "text-ink-secondary hover:bg-bg hover:text-navy"
                            }`}
                          >
                            <Sub size={16} strokeWidth={1.5} aria-hidden="true" />
                            {r}
                            {(contadores[h] ?? 0) > 0 && (
                              <span className="ml-auto grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-warning px-1.5 text-[11px] font-bold text-white">
                                {contadores[h]}
                                <span className="sr-only"> aguardando</span>
                              </span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            );
          }

          return (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              title={recolhido ? rotulo : undefined}
              onClick={() => setAbertoMobile(false)}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                atual ? `bg-active text-petrol-text ${INDICADOR}` : "text-ink-secondary hover:bg-bg hover:text-navy"
              }`}
            >
              <Icone size={20} strokeWidth={1.5} aria-hidden="true" />
              <span className={recolhido ? "lg:sr-only" : ""}>{rotulo}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="min-h-dvh lg:flex">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-navy focus:px-3 focus:py-2 focus:text-white"
      >
        Ir para o conteúdo
      </a>

      {/* Barra superior (celular) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line/70 bg-surface/80 py-3 pl-2 pr-4 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Abrir menu"
            aria-expanded={abertoMobile}
            onClick={() => setAbertoMobile(true)}
            className="rounded-xl border border-transparent p-2.5 text-navy hover:bg-bg"
          >
            <Menu aria-hidden="true" />
          </button>
          <LinkInicio>
            <Logo />
          </LinkInicio>
        </div>
        <Sino itens={notificacoes.itens} naoLidas={notificacoes.naoLidas} pendencias={notificacoes.pendencias} />
      </header>

      {/* Menu em gaveta (celular) */}
      {abertoMobile && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Fechar menu"
            className="absolute inset-0 bg-navy/40 backdrop-blur-[2px]"
            onClick={() => setAbertoMobile(false)}
          />
          <aside className="relative flex h-full w-72 max-w-[85%] animate-deslizar flex-col overflow-y-auto bg-surface shadow-flutuante">
            <div className="flex items-center justify-between border-b border-line/70 p-4">
              <LinkInicio aoClicar={() => setAbertoMobile(false)}>
                <Logo />
              </LinkInicio>
              <button
                type="button"
                aria-label="Fechar menu"
                onClick={() => setAbertoMobile(false)}
                className="rounded-xl p-2.5 text-navy hover:bg-bg"
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1">{renderMenu("gaveta")}</div>
            {rodape}
          </aside>
        </div>
      )}

      {/* Menu lateral (computador) */}
      <aside
        className={`hidden shrink-0 border-r border-line/70 bg-surface/80 backdrop-blur-md transition-[width] duration-300 ease-suave lg:block ${
          recolhido ? "w-20" : "w-64"
        }`}
      >
        <div className="sticky top-0 flex h-dvh flex-col">
          <div
            className={`flex items-center border-b border-line/70 p-4 ${
              recolhido ? "justify-center" : "justify-between"
            }`}
          >
            <LinkInicio>{recolhido ? <LogoSimbolo /> : <Logo />}</LinkInicio>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{renderMenu("lateral")}</div>
          {rodape}
          <div className="border-t border-line/70 p-3">
            <button
              type="button"
              onClick={() => setRecolhido((v) => !v)}
              aria-label={recolhido ? "Expandir menu" : "Recolher menu"}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-muted hover:bg-bg hover:text-navy"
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

      <main id="conteudo" className="min-w-0 flex-1 px-4 py-4 sm:px-6 sm:py-6 lg:px-10 lg:py-8">
        <div className="mb-2 hidden justify-end lg:flex">
          <Sino itens={notificacoes.itens} naoLidas={notificacoes.naoLidas} pendencias={notificacoes.pendencias} />
        </div>
        {/* A chave refaz a entrada suave a cada página. */}
        <div key={pathname} className="animate-entrada">
          {children}
        </div>
        <footer className="mt-12 border-t border-line pt-4 text-xs text-ink-muted">{COPYRIGHT}</footer>
      </main>
    </div>
  );
}
