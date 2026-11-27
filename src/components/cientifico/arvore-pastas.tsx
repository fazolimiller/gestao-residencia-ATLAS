"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Folder, Star } from "lucide-react";

/** `total`: arquivos na pasta, somando as subpastas. */
export type NoPasta = { id: string; name: string; parentId: string | null; total?: number };

/** Pastas da Biblioteca com setinha para abrir as subpastas. Começa recolhida; só o caminho até a pasta atual fica aberto. */
export function ArvorePastas({ nos, atualId, base }: { nos: NoPasta[]; atualId: string | undefined; base: string }) {
  const [abertas, setAbertas] = useState<Set<string>>(() => {
    const ids = new Set<string>();
    let cursor = nos.find((n) => n.id === atualId)?.parentId;
    while (cursor) {
      ids.add(cursor);
      cursor = nos.find((n) => n.id === cursor)?.parentId;
    }
    return ids;
  });

  function alternar(id: string) {
    setAbertas((anteriores) => {
      const novas = new Set(anteriores);
      if (!novas.delete(id)) novas.add(id);
      return novas;
    });
  }

  function Nivel({ paiId }: { paiId: string | null }) {
    const filhos = nos.filter((n) => n.parentId === paiId);
    if (filhos.length === 0) return null;
    return (
      <ul className={paiId ? "ml-4 border-l border-line pl-2" : ""}>
        {filhos.map((n) => {
          const temFilhos = nos.some((f) => f.parentId === n.id);
          const aberta = abertas.has(n.id);
          return (
            <li key={n.id}>
              <div className="flex items-center">
                {temFilhos ? (
                  <button
                    type="button"
                    onClick={() => alternar(n.id)}
                    aria-expanded={aberta}
                    aria-label={`${aberta ? "Recolher" : "Abrir"} subpastas de ${n.name}`}
                    className="grid h-9 w-7 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-bg"
                  >
                    <ChevronRight size={16} aria-hidden="true" className={`transition-transform ${aberta ? "rotate-90" : ""}`} />
                  </button>
                ) : (
                  <span className="w-7 shrink-0" aria-hidden="true" />
                )}
                <Link
                  href={`${base}?pasta=${n.id}`}
                  aria-current={n.id === atualId ? "true" : undefined}
                  className={`flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${
                    n.id === atualId ? "bg-active font-semibold text-petrol-text" : "text-ink-secondary hover:bg-bg"
                  }`}
                >
                  {n.id === "pasta-modelos" ? (
                    <Star size={16} aria-hidden="true" className="shrink-0" />
                  ) : (
                    <Folder size={16} aria-hidden="true" className="shrink-0" />
                  )}
                  <span className="min-w-0 flex-1 break-words">{n.name}</span>
                  {n.total !== undefined && (
                    <span className="shrink-0 text-[11px] font-normal tabular-nums text-ink-muted">
                      {n.total}
                      <span className="sr-only"> arquivo{n.total === 1 ? "" : "s"}</span>
                    </span>
                  )}
                </Link>
              </div>
              {aberta && <Nivel paiId={n.id} />}
            </li>
          );
        })}
      </ul>
    );
  }

  return <Nivel paiId={null} />;
}
