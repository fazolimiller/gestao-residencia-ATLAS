import type { InputHTMLAttributes } from "react";

export function Campo({
  rotulo,
  id,
  ...props
}: { rotulo: string; id: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-navy">
        {rotulo}
      </label>
      <input
        id={id}
        name={id}
        className="mt-1 block w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted"
        {...props}
      />
    </div>
  );
}

export function Erro({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null;
  return (
    <p role="alert" className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
      {mensagem}
    </p>
  );
}

export function BotaoPrimario({
  children,
  pendente,
}: {
  children: React.ReactNode;
  pendente?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={pendente}
      className="w-full rounded-md bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
    >
      {children}
    </button>
  );
}
