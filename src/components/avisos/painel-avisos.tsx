"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Bell, BellRing, CalendarClock, Plus, X } from "lucide-react";
import { AvisoItem } from "./aviso-item";
import type { ItemAviso } from "@/lib/avisos";
import { FormularioAviso } from "./formulario-aviso";
import { AvisoAutomatico } from "./aviso-automatico";
import type { ItemAvisoAutomatico } from "@/lib/avisos-automaticos";

/**
 * Painel de avisos da tela Início: uma área flutuante (elevada, fixa ao rolar no computador) com o sino
 * e a lista de avisos. A coordenação publica por aqui; os demais só leem.
 * No topo ficam os prazos vencidos dos trabalhos científicos (somem quando resolvidos) e os prazos
 * próximos (para residentes, os dos trabalhos nos próximos 30 dias; para a coordenação, as notas da
 * Avaliação a publicar). Depois vêm os avisos automáticos da Avaliação e do Feedback, fixados, para
 * quem ainda tem formulário a responder (a coordenação vê sempre os dois), e então os avisos.
 */
export function PainelAvisos({
  itens,
  coordenacao,
  prazos = [],
  proximos = [],
  automaticos = [],
}: {
  itens: ItemAviso[];
  automaticos?: ItemAvisoAutomatico[];
  coordenacao: boolean;
  prazos?: { chave: string; mensagem: string; link: string }[];
  proximos?: { chave: string; mensagem: string; link: string }[];
}) {
  const naoLidos = itens.filter((i) => !i.lido).length;
  const formularios = automaticos.reduce((n, a) => n + a.pessoais.length, 0);
  const [novoAberto, setNovoAberto] = useState(false);
  const janela = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = janela.current;
    if (!d) return;
    if (novoAberto && !d.open) d.showModal();
    if (!novoAberto && d.open) d.close();
  }, [novoAberto]);

  const SinoIcone = naoLidos > 0 ? BellRing : Bell;

  return (
    <aside
      id="avisos"
      aria-labelledby="avisos-titulo"
      className="overflow-hidden rounded-3xl border border-line/80 bg-surface shadow-flutuante lg:sticky lg:top-6"
    >
      <header className="relative overflow-hidden bg-gradient-to-br from-navy via-navy to-petrol px-5 pb-5 pt-5 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-center gap-3">
          <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25">
            <SinoIcone size={22} strokeWidth={1.6} className={naoLidos > 0 ? "animate-badalo" : ""} aria-hidden="true" />
            {naoLidos > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-semibold text-white ring-2 ring-navy">
                {naoLidos > 9 ? "9+" : naoLidos}
              </span>
            )}
          </span>
          <div className="min-w-0">
            <h2 id="avisos-titulo" className="text-lg font-semibold tracking-tight">
              Avisos
            </h2>
            <p className="text-xs text-white/90" role="status">
              {[
                coordenacao
                  ? `${itens.length} publicado${itens.length === 1 ? "" : "s"}`
                  : naoLidos > 0
                    ? `${naoLidos} para ler`
                    : prazos.length === 0 && proximos.length === 0 && formularios === 0
                      ? "Tudo em dia"
                      : "",
                !coordenacao && formularios > 0 ? `${formularios} formulário${formularios === 1 ? "" : "s"} a responder` : "",
                prazos.length > 0 ? `${prazos.length} prazo${prazos.length === 1 ? "" : "s"} vencido${prazos.length === 1 ? "" : "s"}` : "",
                proximos.length > 0 ? `${proximos.length} prazo${proximos.length === 1 ? "" : "s"} próximo${proximos.length === 1 ? "" : "s"}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          {coordenacao && (
            <button
              type="button"
              onClick={() => setNovoAberto(true)}
              className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-navy shadow-card hover:bg-white/90"
            >
              <Plus size={14} aria-hidden="true" />
              Novo aviso
            </button>
          )}
        </div>
      </header>

      <div className="max-h-[min(68vh,38rem)] overflow-y-auto p-3">
        {prazos.length > 0 && (
          <section aria-labelledby="prazos-titulo" className="mb-3 rounded-2xl border border-danger/25 bg-danger/5">
            <h3 id="prazos-titulo" className="px-4 pt-3 text-xs font-semibold uppercase tracking-wide text-danger">
              Prazos vencidos ({prazos.length})
            </h3>
            <ul className="divide-y divide-danger/10">
              {prazos.map((p) => (
                <li key={p.chave}>
                  <Link href={p.link} className="flex items-start gap-2 px-4 py-3 text-sm text-ink hover:bg-danger/5">
                    <AlertTriangle size={16} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
                    <span>{p.mensagem}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="px-4 pb-3 text-xs text-ink-muted">Some daqui quando a pendência for resolvida.</p>
          </section>
        )}
        {proximos.length > 0 && (
          <section aria-labelledby="proximos-titulo" className="mb-3 rounded-2xl border border-warning/25 bg-warning/5">
            <h3 id="proximos-titulo" className="px-4 pt-3 text-xs font-semibold uppercase tracking-wide text-warning">
              Prazos próximos ({proximos.length})
            </h3>
            <ul className="divide-y divide-warning/10">
              {proximos.map((p) => (
                <li key={p.chave}>
                  <Link href={p.link} className="flex items-start gap-2 px-4 py-3 text-sm text-ink hover:bg-warning/5">
                    <CalendarClock size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
                    <span>{p.mensagem}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="px-4 pb-3 text-xs text-ink-muted">
              {coordenacao ? "Notas da Avaliação a publicar e prazos próximos." : "Prazos dos seus trabalhos nos próximos 30 dias."}
            </p>
          </section>
        )}
        {automaticos.length > 0 && (
          <ul className={`flex flex-col gap-2.5 ${itens.length > 0 ? "mb-2.5" : ""}`}>
            {automaticos.map((a) => (
              <AvisoAutomatico key={a.tipo} item={a} />
            ))}
          </ul>
        )}
        {itens.length === 0 && prazos.length + proximos.length + automaticos.length > 0 ? null : itens.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-10 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-bg text-ink-muted">
              <Bell size={22} strokeWidth={1.5} aria-hidden="true" />
            </span>
            <p className="mt-4 text-sm font-medium text-navy">Nenhum aviso por enquanto</p>
            <p className="mt-1 text-xs text-ink-muted">
              {coordenacao
                ? "Use o botão Novo aviso para publicar o primeiro."
                : "Quando a coordenação publicar um aviso para você, ele aparece aqui."}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {itens.map((item) => (
              <AvisoItem key={item.id} item={item} />
            ))}
          </ul>
        )}
      </div>

      {coordenacao && (
        <dialog
          ref={janela}
          onClose={() => setNovoAberto(false)}
          aria-labelledby="novo-aviso-titulo"
          className="m-auto max-h-[92dvh] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-3xl border border-line bg-surface p-6 text-ink shadow-flutuante"
        >
          <div className="mb-5 flex items-center justify-between">
            <h2 id="novo-aviso-titulo" className="text-xl font-semibold tracking-tight text-navy">
              Novo aviso
            </h2>
            <button
              type="button"
              onClick={() => setNovoAberto(false)}
              aria-label="Fechar"
              className="rounded-xl p-2 text-ink-muted hover:bg-bg hover:text-navy"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          {novoAberto && <FormularioAviso aoSalvar={() => setNovoAberto(false)} />}
        </dialog>
      )}
    </aside>
  );
}
