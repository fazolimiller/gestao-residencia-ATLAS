"use client";

import { useState, useTransition } from "react";
import { escalarDiaria } from "@/server/escala-acoes";

type Residente = { id: string; nome: string; ano: string };

/** Atribuição rápida de um residente a um local em um dia, direto na célula da tabela. */
export function EscalarNaCelula({
  localId,
  data,
  nomeLocal,
  residentes,
}: {
  localId: string;
  data: string;
  nomeLocal: string;
  residentes: Residente[];
}) {
  const [escolhido, setEscolhido] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const rotulo = `Escalar residente em ${nomeLocal} no dia ${data.slice(8)}/${data.slice(5, 7)}`;

  return (
    <div className="mt-1">
      <div className="flex items-center gap-1">
        <select
          aria-label={rotulo}
          value={escolhido}
          onChange={(e) => setEscolhido(e.target.value)}
          className="w-full min-w-0 rounded-md border border-line bg-surface px-1.5 py-1 text-xs"
        >
          <option value="">+ Escalar...</option>
          {residentes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome} ({r.ano})
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={pendente || !escolhido}
          aria-label={`Confirmar: ${rotulo}`}
          onClick={() =>
            iniciar(async () => {
              const r = await escalarDiaria(localId, data, escolhido);
              setErro(r.erro ?? null);
              if (r.ok) setEscolhido("");
            })
          }
          className="rounded-md border border-navy bg-navy px-2 py-1 text-xs font-medium text-white hover:bg-navy/90 disabled:opacity-50"
        >
          {pendente ? "..." : "OK"}
        </button>
      </div>
      {erro && (
        <p role="alert" className="mt-1 text-[11px] text-danger">
          {erro}
        </p>
      )}
    </div>
  );
}
