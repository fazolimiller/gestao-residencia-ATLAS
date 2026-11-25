"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Bell } from "lucide-react";
import { marcarLida, marcarTodasLidas } from "@/server/notificacoes-acoes";

export type ItemNotificacao = {
  id: string;
  mensagem: string;
  link: string | null;
  lida: boolean;
  quando: string;
};

/** Pendência de prazo (trabalhos científicos). Calculada ao abrir o sistema e só some quando é resolvida. */
export type PendenciaSino = { chave: string; mensagem: string; link: string };

/** Sino de notificações dentro do sistema: pendências, contador de não lidas e lista das mais recentes. */
export function Sino({
  itens,
  naoLidas: naoLidasNotificacoes,
  pendencias = [],
}: {
  itens: ItemNotificacao[];
  naoLidas: number;
  pendencias?: PendenciaSino[];
}) {
  const naoLidas = naoLidasNotificacoes + pendencias.length;
  const [aberto, setAberto] = useState(false);
  const [pendente, iniciar] = useTransition();
  const raiz = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!aberto) return;
    function fora(e: MouseEvent) {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false);
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") setAberto(false);
    }
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  function abrirItem(item: ItemNotificacao) {
    iniciar(async () => {
      if (!item.lida) await marcarLida(item.id);
      setAberto(false);
      if (item.link) router.push(item.link);
    });
  }

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-haspopup="true"
        aria-label={naoLidas > 0 ? `Notificações: ${naoLidas} não lida${naoLidas > 1 ? "s" : ""}` : "Notificações"}
        className="relative rounded-full border border-line bg-surface p-2.5 text-navy shadow-card hover:shadow-realce"
      >
        <Bell size={20} strokeWidth={1.5} aria-hidden="true" />
        {naoLidas > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-semibold text-white ring-2 ring-surface">
            {naoLidas > 9 ? "9+" : naoLidas}
          </span>
        )}
      </button>

      {aberto && (
        <div
          role="region"
          aria-label="Lista de notificações"
          className="absolute right-0 z-50 mt-3 w-[min(24rem,calc(100vw-2rem))] origin-top-right animate-aparecer overflow-hidden rounded-2xl border border-line bg-surface shadow-flutuante"
        >
          <div className="flex items-center justify-between border-b border-line bg-bg/60 px-4 py-3">
            <h2 className="text-sm font-semibold text-navy">Notificações</h2>
            {naoLidasNotificacoes > 0 && (
              <button
                type="button"
                disabled={pendente}
                onClick={() => iniciar(async () => void (await marcarTodasLidas()))}
                className="text-xs font-medium text-petrol-text hover:underline disabled:opacity-60"
              >
                Marcar todas como lidas
              </button>
            )}
          </div>
          {pendencias.length > 0 && (
            <div className="border-b border-line bg-danger/5">
              <h3 className="px-4 pt-3 text-xs font-semibold uppercase tracking-wide text-danger">
                Pendências ({pendencias.length})
              </h3>
              <ul className="max-h-48 divide-y divide-danger/10 overflow-y-auto">
                {pendencias.map((p) => (
                  <li key={p.chave}>
                    <Link
                      href={p.link}
                      onClick={() => setAberto(false)}
                      className="flex items-start gap-2 px-4 py-3 text-sm text-ink hover:bg-danger/5"
                    >
                      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
                      <span>{p.mensagem}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="px-4 pb-3 text-xs text-ink-muted">A pendência some quando for resolvida no trabalho.</p>
            </div>
          )}
          {itens.length === 0 && pendencias.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-ink-muted">Nenhuma notificação por enquanto.</p>
          ) : itens.length === 0 ? null : (
            <ul className="max-h-96 divide-y divide-line overflow-y-auto">
              {itens.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => abrirItem(item)}
                    className={`block w-full px-4 py-3 text-left text-sm hover:bg-bg ${item.lida ? "text-ink-secondary" : "bg-active/50 text-ink"}`}
                  >
                    <span className="flex items-start gap-2">
                      {!item.lida && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-petrol" aria-label="Não lida" />}
                      <span>
                        {item.mensagem}
                        <span className="mt-0.5 block text-xs text-ink-muted">{item.quando}</span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
