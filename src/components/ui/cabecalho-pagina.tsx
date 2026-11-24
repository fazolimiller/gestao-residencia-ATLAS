export function CabecalhoPagina({
  titulo,
  descricao,
}: {
  titulo: string;
  descricao?: string;
}) {
  return (
    <header className="mb-8">
      <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight text-navy">{titulo}</h1>
      {descricao && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-secondary">{descricao}</p>}
    </header>
  );
}

export function Cartao({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-card">
      <h2 className="text-base font-semibold tracking-tight text-navy">{titulo}</h2>
      <div className="mt-3 text-sm leading-relaxed text-ink-secondary">{children}</div>
    </section>
  );
}
