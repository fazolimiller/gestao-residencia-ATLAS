"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { EllipsisVertical, Share, Smartphone, X } from "lucide-react";
import { CHAVE_DISPENSADO, deveMostrarAviso, plataformaMovel, type Plataforma } from "@/lib/instalar-app";

/** Evento do Chrome/Android que permite abrir a janela de instalação a partir de um botão. */
type EventoInstalacao = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function lerDispensado(): string | null {
  try {
    return window.localStorage.getItem(CHAVE_DISPENSADO);
  } catch {
    return null;
  }
}

function guardarDispensado() {
  try {
    window.localStorage.setItem(CHAVE_DISPENSADO, String(Date.now()));
  } catch {
    // Sem armazenamento (navegação anônima): o aviso só some até recarregar.
  }
}

function abertoComoApp(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Aviso flutuante da tela Início, só no celular e com o Atlas aberto no navegador: convida a
 * adicionar o Atlas à tela inicial. No Android com Chrome, o botão "Instalar" abre a janela do
 * navegador; no iPhone (e nos navegadores sem essa janela), mostra o passo a passo.
 */
export function AvisoInstalar() {
  const [plataforma, setPlataforma] = useState<Plataforma | null>(null);
  const [visivel, setVisivel] = useState(false);
  const [evento, setEvento] = useState<EventoInstalacao | null>(null);

  useEffect(() => {
    const p = plataformaMovel(navigator.userAgent, navigator.maxTouchPoints);
    const mostrar = deveMostrarAviso({
      plataforma: p,
      instalado: abertoComoApp(),
      dispensadoEm: lerDispensado(),
      agora: Date.now(),
    });
    // Adiado para depois da primeira pintura: o aviso entra sem atrasar a tela.
    const t = window.setTimeout(() => {
      setPlataforma(p);
      setVisivel(mostrar);
    }, 800);

    const aoPoderInstalar = (e: Event) => {
      e.preventDefault();
      setEvento(e as EventoInstalacao);
    };
    const aoInstalar = () => setVisivel(false);
    window.addEventListener("beforeinstallprompt", aoPoderInstalar);
    window.addEventListener("appinstalled", aoInstalar);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("beforeinstallprompt", aoPoderInstalar);
      window.removeEventListener("appinstalled", aoInstalar);
    };
  }, []);

  if (!visivel || !plataforma) return null;

  function dispensar() {
    guardarDispensado();
    setVisivel(false);
  }

  async function instalar() {
    if (!evento) return;
    await evento.prompt();
    const { outcome } = await evento.userChoice;
    setEvento(null);
    if (outcome === "accepted") setVisivel(false);
  }

  // Portal no <body>: dentro do conteúdo, a animação de entrada (transform) prenderia o `fixed`.
  return createPortal(
    <aside
      aria-labelledby="aviso-instalar-titulo"
      className="fixed inset-x-3 bottom-3 z-30 animate-entrada rounded-2xl border border-line bg-surface p-4 shadow-card lg:hidden"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-navy text-white" aria-hidden="true">
          <Smartphone className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="aviso-instalar-titulo" className="text-sm font-semibold text-navy">
            Tenha o Atlas na tela inicial
          </h2>
          {evento ? (
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
              Abra o Atlas como um aplicativo, direto do ícone, sem a barra do navegador.
            </p>
          ) : plataforma === "ios" ? (
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
              Toque em <strong className="font-semibold text-ink">Compartilhar</strong>{" "}
              <Share className="inline h-4 w-4 align-[-2px] text-navy" aria-hidden="true" /> (no Safari, pode estar no
              menu ⋯) e depois em <strong className="font-semibold text-ink">Adicionar à Tela de Início</strong>.
            </p>
          ) : (
            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
              Toque no menu do navegador{" "}
              <EllipsisVertical className="inline h-4 w-4 align-[-2px] text-navy" aria-hidden="true" /> e depois em{" "}
              <strong className="font-semibold text-ink">Adicionar à tela inicial</strong> ou{" "}
              <strong className="font-semibold text-ink">Instalar app</strong>.
            </p>
          )}
          <div className="mt-3 flex gap-2">
            {evento && (
              <button
                type="button"
                onClick={instalar}
                className="rounded-xl bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90"
              >
                Instalar
              </button>
            )}
            <button
              type="button"
              onClick={dispensar}
              className="rounded-xl border border-line px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-bg"
            >
              Agora não
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dispensar}
          aria-label="Fechar aviso"
          className="-mr-1 -mt-1 rounded-lg p-1.5 text-ink-muted hover:bg-bg hover:text-navy"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </aside>,
    document.body,
  );
}
