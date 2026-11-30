"use client";

import { useState } from "react";
import { iniciais } from "@/lib/nome-curto";

/**
 * Foto da pessoa (a do Google, quando houver) ou as iniciais. Se a foto não carregar, volta às
 * iniciais. `referrerPolicy` evita mandar ao Google o endereço da página do Atlas.
 */
export function Avatar({
  nome,
  foto,
  tamanho = 36,
  className = "bg-navy text-white",
}: {
  nome: string;
  foto?: string | null;
  tamanho?: number;
  /** Cores das iniciais. */
  className?: string;
}) {
  const [falhou, setFalhou] = useState(false);
  const estilo = { width: tamanho, height: tamanho, fontSize: Math.max(10, Math.round(tamanho * 0.34)) };
  if (foto && !falhou) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- foto externa do Google, sem otimização do Next
      <img
        src={foto}
        alt=""
        width={tamanho}
        height={tamanho}
        referrerPolicy="no-referrer"
        onError={() => setFalhou(true)}
        className="shrink-0 rounded-full object-cover"
        style={estilo}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-semibold tracking-wide ${className}`}
      style={estilo}
    >
      {iniciais(nome)}
    </span>
  );
}
