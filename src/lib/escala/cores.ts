/**
 * Cores que a coordenação escolhe para cada serviço no quadro de rodízio. Todas vêm da identidade
 * visual (brand/tokens.css), com texto em contraste mínimo de 4,5:1. O ouro fica reservado às férias.
 * O banco guarda só a chave (`site.color`); sem cor escolhida vale o padrão do tipo.
 */

export const CORES_SERVICO = {
  "petroleo-claro": { nome: "Petróleo claro", classe: "bg-active text-petrol-text shadow-[inset_3px_0_0_var(--atlas-petrol)]" },
  petroleo: { nome: "Petróleo", classe: "bg-petrol text-white" },
  "marinho-claro": { nome: "Marinho claro", classe: "bg-navy/10 text-navy shadow-[inset_3px_0_0_var(--atlas-navy)]" },
  marinho: { nome: "Marinho", classe: "bg-navy text-white" },
  "turquesa-claro": { nome: "Turquesa claro", classe: "bg-turquoise/15 text-navy shadow-[inset_3px_0_0_var(--atlas-turquoise)]" },
  turquesa: { nome: "Turquesa", classe: "bg-turquoise text-navy" },
  "verde-claro": { nome: "Verde claro", classe: "bg-success/10 text-success shadow-[inset_3px_0_0_var(--atlas-success)]" },
  verde: { nome: "Verde", classe: "bg-success text-white" },
  "ardosia-claro": { nome: "Ardósia clara", classe: "bg-ink-muted/10 text-ink-secondary shadow-[inset_3px_0_0_var(--atlas-text-muted)]" },
  ardosia: { nome: "Ardósia", classe: "bg-ink-muted text-white" },
} as const;

export type CorServico = keyof typeof CORES_SERVICO;

export const CHAVES_COR = Object.keys(CORES_SERVICO) as CorServico[];

/** Cor padrão de cada tipo (a mesma usada antes de existir a escolha). */
export const COR_PADRAO: Record<"INTERNAL" | "EXTERNAL", CorServico> = {
  INTERNAL: "petroleo-claro",
  EXTERNAL: "marinho",
};

export function ehCorServico(valor: unknown): valor is CorServico {
  return typeof valor === "string" && Object.hasOwn(CORES_SERVICO, valor);
}

/** A cor efetiva do serviço: a escolhida, ou o padrão do tipo. */
export function corDoServico(cor: string | null | undefined, tipo: "INTERNAL" | "EXTERNAL"): CorServico {
  return ehCorServico(cor) ? cor : COR_PADRAO[tipo];
}
