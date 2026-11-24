const SELECT =
  "mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink";
const INPUT = SELECT;

export type DadosServico = {
  id?: string;
  nome: string;
  tipo: "INTERNAL" | "EXTERNAL";
  usos: ("ROTATION" | "DAILY" | "SHIFT")[];
  cobertura: number;
  ativo?: boolean;
};

export const ROTULO_TIPO = { INTERNAL: "Interno", EXTERNAL: "Externo" } as const;
export const ROTULO_USO = {
  ROTATION: "Estágio (30 dias)",
  DAILY: "Escala diária",
  SHIFT: "Plantão (não usado)",
} as const;

/** Usos que aparecem para marcar no cadastro. Os plantões não têm mais local. */
export const USOS_SELECIONAVEIS = ["ROTATION", "DAILY"] as const;

/** Campos compartilhados entre "novo" e "editar". `prefixo` evita ids repetidos na página. */
export function CamposServico({ prefixo, inicial }: { prefixo: string; inicial?: DadosServico }) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <label htmlFor={`${prefixo}-nome`} className="block text-sm font-medium text-navy">
          Nome
        </label>
        <input
          id={`${prefixo}-nome`}
          name="nome"
          defaultValue={inicial?.nome}
          required
          maxLength={80}
          className={INPUT}
        />
      </div>
      <div>
        <label htmlFor={`${prefixo}-tipo`} className="block text-sm font-medium text-navy">
          Tipo
        </label>
        <select
          id={`${prefixo}-tipo`}
          name="tipo"
          defaultValue={inicial?.tipo ?? "INTERNAL"}
          className={SELECT}
        >
          <option value="INTERNAL">Interno (no hospital da residência)</option>
          <option value="EXTERNAL">Externo (outra instituição)</option>
        </select>
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-navy">Usado em</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {USOS_SELECIONAVEIS.map((uso) => (
            <label key={uso} className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                name="usos"
                value={uso}
                defaultChecked={inicial?.usos.includes(uso)}
                className="h-4 w-4"
              />
              {ROTULO_USO[uso]}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={`${prefixo}-cobertura`} className="block text-sm font-medium text-navy">
          Mínimo de residentes por dia útil (escala diária)
        </label>
        <input
          id={`${prefixo}-cobertura`}
          name="cobertura"
          type="number"
          min={0}
          max={20}
          defaultValue={inicial?.cobertura ?? 0}
          className={`${INPUT} max-w-28`}
        />
        <p className="mt-1 text-xs text-ink-muted">
          Use 0 se não houver mínimo. Dá para escalar mais residentes do que o mínimo; a escala só avisa se faltar.
        </p>
      </div>
    </div>
  );
}
