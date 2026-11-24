"use client";

import { useState, useTransition } from "react";
import { atribuirResidente } from "@/server/escala-acoes";

type Residente = { id: string; nome: string; ano: string };

export function AtribuirResidente({ plantaoId, residentes }: { plantaoId: string; residentes: Residente[] }) {
  const [escolhido, setEscolhido] = useState("");
  const [mensagem, setMensagem] = useState<{ erro?: string; ok?: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor={`atrib-${plantaoId}`} className="block text-xs font-medium text-navy">Atribuir residente</label>
          <select
            id={`atrib-${plantaoId}`}
            value={escolhido}
            onChange={(e) => setEscolhido(e.target.value)}
            className="mt-1 rounded-md border border-line bg-surface px-3 py-2 text-sm"
          >
            <option value="">Escolha...</option>
            {residentes.map((r) => (
              <option key={r.id} value={r.id}>{r.nome} ({r.ano})</option>
            ))}
          </select>
        </div>
        <button
          type="button"
          disabled={pendente || !escolhido}
          onClick={() =>
            iniciar(async () => {
              const r = await atribuirResidente(plantaoId, escolhido);
              setMensagem(r);
              if (r.ok) setEscolhido("");
            })
          }
          className="rounded-md border border-navy bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy/90 disabled:opacity-60"
        >
          {pendente ? "Atribuindo..." : "Atribuir"}
        </button>
      </div>
      <div aria-live="polite">
        {mensagem?.erro && <p className="text-xs text-danger">{mensagem.erro}</p>}
        {mensagem?.ok && <p className="text-xs text-success">{mensagem.ok}</p>}
      </div>
    </div>
  );
}
