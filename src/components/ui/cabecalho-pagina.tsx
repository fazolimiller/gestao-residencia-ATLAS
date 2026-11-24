export function CabecalhoPagina({
  titulo,
  descricao,
}: {
  titulo: string;
  descricao?: string;
}) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold text-navy">{titulo}</h1>
      {descricao && (
        <p className="mt-1 text-sm text-ink-secondary">{descricao}</p>
      )}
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
    <section className="rounded-lg border border-line bg-surface p-5">
      <h2 className="text-base font-semibold text-navy">{titulo}</h2>
      <div className="mt-3 text-sm text-ink-secondary">{children}</div>
    </section>
  );
}
