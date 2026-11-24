import Link from "next/link";

export default function NaoEncontrada() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-semibold text-navy">Página não encontrada</h1>
      <p className="mt-2 max-w-md text-sm text-ink-secondary">
        O endereço não existe ou foi movido. Volte ao início e use o menu para navegar.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-md bg-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy/90"
      >
        Ir para o início
      </Link>
    </main>
  );
}
