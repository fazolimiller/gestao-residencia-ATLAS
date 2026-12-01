"use client";

import { useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { CHAVES_COR, CORES_SERVICO, corDoServico, type CorServico } from "@/lib/escala/cores";

const INPUT = "mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink";

export type DadosServico = {
  id?: string;
  nome: string;
  tipo: "INTERNAL" | "EXTERNAL";
  usos: ("ROTATION" | "DAILY" | "SHIFT")[];
  cobertura: number;
  /** Chave da cor no quadro de rodízio; vazio = padrão do tipo. */
  cor?: string | null;
  /** Estágio que conta como rotina no Início. */
  rotina?: boolean;
  ativo?: boolean;
};

export const ROTULO_TIPO = { INTERNAL: "Interno", EXTERNAL: "Externo" } as const;
export const ROTULO_USO = {
  ROTATION: "Estágio",
  DAILY: "Escala diária",
  SHIFT: "Plantão",
} as const;

/** Usos que aparecem para marcar no cadastro. Os plantões não têm mais local. */
export const USOS_SELECIONAVEIS = ["ROTATION", "DAILY"] as const;

const TIPOS = [
  { valor: "INTERNAL", titulo: "Interno" },
  { valor: "EXTERNAL", titulo: "Externo" },
] as const;
const USOS_TEXTO = { ROTATION: "Estágio (rodízio de 30 dias)", DAILY: "Escala diária" } as const;

/** Campos compartilhados entre "novo" e "editar". `prefixo` evita ids repetidos na página. */
export function CamposServico({ prefixo, inicial }: { prefixo: string; inicial?: DadosServico }) {
  const [tipo, setTipo] = useState<"INTERNAL" | "EXTERNAL">(inicial?.tipo ?? "INTERNAL");
  const [cobertura, setCobertura] = useState(inicial?.cobertura ?? 0);
  // Sem cor escolhida, a cor acompanha o tipo (padrão); escolhida, fica fixa.
  const [cor, setCor] = useState<CorServico | null>(inicial?.cor ? corDoServico(inicial.cor, inicial.tipo) : null);
  const corEfetiva = cor ?? corDoServico(null, tipo);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <label htmlFor={`${prefixo}-nome`} className="block text-sm font-medium text-navy">
          Nome
        </label>
        <input id={`${prefixo}-nome`} name="nome" defaultValue={inicial?.nome} required maxLength={80} className={INPUT} />
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-navy">Tipo</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {TIPOS.map((t) => (
            <label
              key={t.valor}
              className={`cursor-pointer rounded-xl border px-3 py-2.5 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-petrol ${
                tipo === t.valor ? "border-navy ring-1 ring-inset ring-navy" : "border-line hover:border-ink-muted/40"
              }`}
            >
              <input
                type="radio"
                name="tipo"
                value={t.valor}
                checked={tipo === t.valor}
                onChange={() => setTipo(t.valor)}
                className="sr-only"
              />
              <span className="block text-sm font-semibold text-navy">{t.titulo}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium text-navy">Cor no quadro de rodízio</legend>
        <input type="hidden" name="cor" value={cor ?? ""} />
        <div className="mt-1.5 grid grid-cols-5 gap-2">
          {CHAVES_COR.map((chave) => {
            const escolhida = corEfetiva === chave;
            return (
              <label
                key={chave}
                title={CORES_SERVICO[chave].nome}
                className="group flex cursor-pointer flex-col items-center gap-1 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-petrol rounded-lg"
              >
                <input
                  type="radio"
                  name={`${prefixo}-cor`}
                  value={chave}
                  checked={escolhida}
                  onChange={() => setCor(chave)}
                  className="sr-only"
                />
                <span
                  className={`grid h-9 w-full place-items-center rounded-lg ${CORES_SERVICO[chave].classe} ${
                    escolhida ? "ring-2 ring-navy ring-offset-2" : "ring-1 ring-inset ring-line"
                  }`}
                  aria-hidden="true"
                >
                  {escolhida ? <Check size={16} /> : <span className="text-[11px] font-semibold">Aa</span>}
                </span>
                <span className="text-center text-[10.5px] leading-tight text-ink-secondary">{CORES_SERVICO[chave].nome}</span>
              </label>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-ink-muted">
          {cor ? "Vale para todos os estágios deste serviço." : "Sem escolha, interno fica em petróleo claro e externo em marinho."}
        </p>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium text-navy">Usado em</legend>
        <div className="mt-1.5 flex flex-col gap-1.5">
          {USOS_SELECIONAVEIS.map((uso) => (
            <label key={uso} className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" name="usos" value={uso} defaultChecked={inicial?.usos.includes(uso)} className="h-4 w-4" />
              {USOS_TEXTO[uso]}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" name="rotina" value="1" defaultChecked={inicial?.rotina} className="mt-0.5 h-4 w-4" />
          <span>
            <span className="font-medium text-navy">Rotina</span>
            <span className="block text-xs text-ink-muted">
              Quem está neste estágio aparece na Rotina do Início, nos dias úteis.
            </span>
          </span>
        </label>
      </div>

      <div>
        <p id={`${prefixo}-cob-rotulo`} className="text-sm font-medium text-navy">
          Mínimo de residentes por dia útil
        </p>
        <input type="hidden" name="cobertura" value={cobertura} />
        <div
          role="group"
          aria-labelledby={`${prefixo}-cob-rotulo`}
          className="mt-1.5 inline-flex items-center overflow-hidden rounded-xl border border-line bg-surface"
        >
          <button
            type="button"
            onClick={() => setCobertura((n) => Math.max(0, n - 1))}
            disabled={cobertura === 0}
            aria-label="Menos um residente"
            className="grid h-9 w-9 place-items-center text-ink-secondary hover:bg-bg disabled:opacity-40"
          >
            <Minus size={14} aria-hidden="true" />
          </button>
          <output aria-live="polite" className="min-w-9 text-center font-semibold tabular-nums text-navy">
            {cobertura}
          </output>
          <button
            type="button"
            onClick={() => setCobertura((n) => Math.min(20, n + 1))}
            disabled={cobertura === 20}
            aria-label="Mais um residente"
            className="grid h-9 w-9 place-items-center text-ink-secondary hover:bg-bg disabled:opacity-40"
          >
            <Plus size={14} aria-hidden="true" />
          </button>
        </div>
        <p className="mt-1.5 text-xs text-ink-muted">
          Vale para a escala diária. A Escala do mês avisa quando faltar gente; 0 = sem mínimo.
        </p>
      </div>
    </div>
  );
}
