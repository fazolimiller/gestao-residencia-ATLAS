"use client";

import { criarDiarias } from "@/server/escala-acoes";
import { useFormulario } from "@/lib/use-formulario";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

const SELECT = "mt-1 block w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink";

export function FormularioDiarias({
  locais,
  residentes,
  dataInicial,
}: {
  locais: { id: string; nome: string }[];
  residentes: { id: string; nome: string; ano: string }[];
  dataInicial: string;
}) {
  const [estado, aoEnviar, pendente] = useFormulario(criarDiarias);

  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4" key={estado.ok ?? "novo"}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="d-local" className="block text-sm font-medium text-navy">Local</label>
          <select id="d-local" name="local" defaultValue="" required className={SELECT}>
            <option value="" disabled>Escolha...</option>
            {locais.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="d-res" className="block text-sm font-medium text-navy">Residente</label>
          <select id="d-res" name="residente" defaultValue="" required className={SELECT}>
            <option value="" disabled>Escolha...</option>
            {residentes.map((r) => <option key={r.id} value={r.id}>{r.nome} ({r.ano})</option>)}
          </select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="De" id="inicio" type="date" defaultValue={dataInicial} required />
        <Campo rotulo="Até (opcional)" id="fim" type="date" />
      </div>
      <Erro mensagem={estado.erro} />
      {estado.ok && <p role="status" className="text-sm text-success">{estado.ok}</p>}
      <BotaoPrimario pendente={pendente}>{pendente ? "Escalando..." : "Escalar"}</BotaoPrimario>
    </form>
  );
}
