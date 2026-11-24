"use client";

import { useState } from "react";
import { criarPeriodo } from "@/server/escala-acoes";
import { useFormulario } from "@/lib/use-formulario";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

const SELECT = "mt-1 block w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink";

type Residente = { id: string; nome: string; ano: string };
type Servico = { id: string; nome: string; tipo: "INTERNAL" | "EXTERNAL" };

export function FormularioPeriodo({ residentes, servicos }: { residentes: Residente[]; servicos: Servico[] }) {
  const [estado, aoEnviar, pendente] = useFormulario(criarPeriodo);
  const [tipo, setTipo] = useState("STAGE");

  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4" key={estado.ok ?? "novo"}>
      <div>
        <label htmlFor="residente" className="block text-sm font-medium text-navy">Residente</label>
        <select id="residente" name="residente" defaultValue="" required className={SELECT}>
          <option value="" disabled>Escolha...</option>
          {residentes.map((r) => (
            <option key={r.id} value={r.id}>{r.nome} ({r.ano})</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="tipo" className="block text-sm font-medium text-navy">Tipo</label>
        <select id="tipo" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className={SELECT}>
          <option value="STAGE">Estágio</option>
          <option value="VACATION">Férias</option>
        </select>
      </div>
      {tipo === "STAGE" && (
        <div>
          <label htmlFor="servico" className="block text-sm font-medium text-navy">Serviço</label>
          <select id="servico" name="servico" defaultValue="" required className={SELECT}>
            <option value="" disabled>Escolha...</option>
            {servicos.map((s) => (
              <option key={s.id} value={s.id}>{s.nome} ({s.tipo === "INTERNAL" ? "interno" : "externo"})</option>
            ))}
          </select>
        </div>
      )}
      <Campo rotulo="Início" id="inicio" type="date" required />
      <div>
        <Campo rotulo="Término (opcional)" id="fim" type="date" />
        <p className="mt-1 text-xs text-ink-muted">Se ficar em branco, o período dura 30 dias a partir do início.</p>
      </div>
      <Erro mensagem={estado.erro} />
      {estado.ok && <p role="status" className="text-sm text-success">{estado.ok}</p>}
      <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Cadastrar período"}</BotaoPrimario>
    </form>
  );
}
