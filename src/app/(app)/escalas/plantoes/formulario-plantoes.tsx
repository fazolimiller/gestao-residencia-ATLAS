"use client";

import { criarPlantoes } from "@/server/escala-acoes";
import { useFormulario } from "@/lib/use-formulario";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

const SELECT = "mt-1 block w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink";
const SEMANA = [
  { v: 1, r: "Seg" },
  { v: 2, r: "Ter" },
  { v: 3, r: "Qua" },
  { v: 4, r: "Qui" },
  { v: 5, r: "Sex" },
  { v: 6, r: "Sáb" },
  { v: 0, r: "Dom" },
];

export function FormularioPlantoes({
  locais,
  dataInicial,
}: {
  locais: { id: string; nome: string }[];
  dataInicial: string;
}) {
  const [estado, aoEnviar, pendente] = useFormulario(criarPlantoes);

  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4" key={estado.ok ?? "novo"}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="De" id="inicio" type="date" defaultValue={dataInicial} required />
        <div>
          <Campo rotulo="Até (opcional)" id="fim" type="date" />
        </div>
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
          Sem data final, cria só o plantão do dia &quot;De&quot; (se o dia da semana estiver marcado). O horário de 7h às 19h em dia útil é rotina e não precisa de plantão.
        </p>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="tipo-plantao" className="block text-sm font-medium text-navy">Tipo</label>
          <select id="tipo-plantao" name="tipo" defaultValue="NIGHT" className={SELECT}>
            <option value="NIGHT">Noturno (19h às 22h)</option>
            <option value="DAY">Diurno (7h às 19h) — só fim de semana e feriado</option>
            <option value="STANDBY">Sobreaviso</option>
          </select>
        </div>
        <div>
          <label htmlFor="local-plantao" className="block text-sm font-medium text-navy">Local</label>
          <select id="local-plantao" name="local" defaultValue="" required className={SELECT}>
            <option value="" disabled>Escolha...</option>
            {locais.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
          </select>
        </div>
        <Campo rotulo="Vagas" id="vagas" type="number" min={1} max={20} defaultValue={1} required />
      </div>
      <Erro mensagem={estado.erro} />
      {estado.ok && <p role="status" className="text-sm text-success">{estado.ok}</p>}
      <BotaoPrimario pendente={pendente}>{pendente ? "Criando..." : "Criar plantões"}</BotaoPrimario>
    </form>
  );
}
