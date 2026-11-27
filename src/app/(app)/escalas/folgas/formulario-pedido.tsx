"use client";

import { useState } from "react";
import { pedirFolga } from "@/server/folgas-acoes";
import { useFormulario } from "@/lib/use-formulario";
import { TIPOS_PEDIDO } from "@/lib/folgas";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

const SELECT = "mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink";

export function FormularioPedido({
  planejadas,
  trocaInicial,
}: {
  planejadas: { id: string; rotulo: string }[];
  /** Id de uma folga planejada para já abrir o pedido de troca com ela escolhida (atalho da Minha escala). */
  trocaInicial?: string;
}) {
  const trocaValida = trocaInicial && planejadas.some((p) => p.id === trocaInicial) ? trocaInicial : "";
  const [estado, aoEnviar, pendente] = useFormulario(pedirFolga);
  const [modo, setModo] = useState<"FOLGA" | "TROCA">(trocaValida ? "TROCA" : "FOLGA");

  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4" key={estado.ok ?? "novo"}>
      <fieldset>
        <legend className="text-sm font-medium text-navy">O que você quer pedir?</legend>
        <div className="mt-1 flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="radio" name="modo" value="FOLGA" checked={modo === "FOLGA"} onChange={() => setModo("FOLGA")} className="h-4 w-4" />
            Folga
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="radio" name="modo" value="TROCA" checked={modo === "TROCA"} onChange={() => setModo("TROCA")} className="h-4 w-4" />
            Trocar uma folga planejada
          </label>
        </div>
      </fieldset>

      {modo === "FOLGA" ? (
        <div>
          <label htmlFor="tipo" className="block text-sm font-medium text-navy">Tipo</label>
          <select id="tipo" name="tipo" defaultValue="Folga" className={SELECT}>
            {TIPOS_PEDIDO.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      ) : (
        <div>
          <label htmlFor="troca" className="block text-sm font-medium text-navy">Folga planejada a trocar</label>
          <select id="troca" name="troca" defaultValue={trocaValida} required className={SELECT}>
            <option value="" disabled>Escolha...</option>
            {planejadas.map((p) => <option key={p.id} value={p.id}>{p.rotulo}</option>)}
          </select>
          {planejadas.length === 0 && (
            <p className="mt-1 text-xs text-ink-muted">Você não tem folgas planejadas publicadas para trocar.</p>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo={modo === "TROCA" ? "Nova data (início)" : "Início"} id="inicio" type="date" required />
        <Campo rotulo={modo === "TROCA" ? "Nova data (fim, opcional)" : "Fim (opcional)"} id="fim" type="date" />
      </div>

      <div>
        <label htmlFor="justificativa" className="block text-sm font-medium text-navy">Justificativa (opcional)</label>
        <textarea
          id="justificativa"
          name="justificativa"
          rows={3}
          maxLength={500}
          className="mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
        />
      </div>

      <Erro mensagem={estado.erro} />
      {estado.ok && <p role="status" className="text-sm text-success">{estado.ok}</p>}
      <BotaoPrimario pendente={pendente}>{pendente ? "Enviando..." : "Enviar pedido"}</BotaoPrimario>
    </form>
  );
}
