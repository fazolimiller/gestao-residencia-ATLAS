import Link from "next/link";

export type OpcaoSegmentado = { chave: string; href: string; rotulo: React.ReactNode; ativo: boolean };

/**
 * Seletor segmentado (abas em pílula) feito de links: funciona sem JavaScript e mantém o endereço.
 * `rotulo` nomeia a navegação para leitores de tela; `exibicao` troca o "inline-flex" padrão
 * (ex.: "hidden md:inline-flex" para esconder no celular).
 */
export function Segmentado({
  rotulo,
  opcoes,
  exibicao = "inline-flex",
  className = "",
  atual = "page",
}: {
  rotulo: string;
  opcoes: OpcaoSegmentado[];
  exibicao?: string;
  className?: string;
  /** Valor de aria-current da opção ativa. */
  atual?: "page" | "true";
}) {
  return (
    <nav aria-label={rotulo} className={`${exibicao} flex-wrap rounded-xl bg-line/70 p-1 text-[13px] ${className}`}>
      {opcoes.map((o) => (
        <Link
          key={o.chave}
          href={o.href}
          aria-current={o.ativo ? atual : undefined}
          className={`rounded-lg px-3 py-1.5 font-medium ${o.ativo ? "bg-surface text-navy shadow-sm" : "text-ink-secondary hover:text-navy"}`}
        >
          {o.rotulo}
        </Link>
      ))}
    </nav>
  );
}
