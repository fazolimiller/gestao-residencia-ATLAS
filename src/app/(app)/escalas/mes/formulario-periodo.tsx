"use client";

import { escalarEmPeriodo } from "@/server/escala-acoes";
import { useFormulario } from "@/lib/use-formulario";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

const SELECT = "mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink";
const SEMANA = [
  { v: 1, r: "Seg" },
  { v: 2, r: "Ter" },
  { v: 3, r: "Qua" },
  { v: 4, r: "Qui" },
  { v: 5, r: "Sex" },
  { v: 6, r: "Sáb" },
  { v: 0, r: "Dom" },
];

export function FormularioPeriodoEscala({
  colunas,
  residentes,
  dataInicial,
}: {
  colunas: { id: string; rotulo: string }[];
  residentes: { id: string; nome: string; ano: string }[];
  dataInicial: string;
}) {
  const [estado, aoEnviar, pendente] = useFormulario(escalarEmPeriodo);

  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4" key={estado.ok ?? "novo"}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="p-coluna" className="block text-sm font-medium text-navy">Coluna</label>
          <select id="p-coluna" name="coluna" defaultValue="" required className={SELECT}>
            <option value="" disabled>Escolha...</option>
            {colunas.map((c) => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="p-res" className="block text-sm font-medium text-navy">Residente</label>
          <select id="p-res" name="residente" defaultValue="" required className={SELECT}>
            <option value="" disabled>Escolha...</option>
            {residentes.map((r) => <option key={r.id} value={r.id}>{r.nome} ({r.ano})</option>)}
          </select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="De" id="inicio" type="date" defaultValue={dataInicial} required />
        <Campo rotulo="Até (opcional)" id="fim" type="date" />
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-navy">Dias da semana</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {SEMANA.map((d) => (
            <label key={d.v} className="flex items-center gap-1.5 text-sm text-ink">
              <input type="checkbox" name="semana" value={d.v} defaultChecked className="h-4 w-4" />
              {d.r}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-ink-muted">
          Dias que não valem para a coluna ficam de fora: escalas diárias só em dias úteis; rotina só em sábado e feriado; domingo não tem escala. Para Folga vale o período inteiro, em um único registro.
        </p>
      </fieldset>
      <Erro mensagem={estado.erro} />
      {estado.ok && <p role="status" className="text-sm text-success">{estado.ok}</p>}
      <BotaoPrimario pendente={pendente}>{pendente ? "Escalando..." : "Escalar no período"}</BotaoPrimario>
    </form>
  );
}
