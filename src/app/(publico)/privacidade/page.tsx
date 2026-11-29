import type { Metadata } from "next";
import Link from "next/link";
import { TERMO_PARAGRAFOS, TERMO_TITULO } from "@/lib/termo";

export const metadata: Metadata = {
  title: "Termo de uso e privacidade",
  description: "Como o Atlas trata os dados das pessoas da residência médica.",
};

/** Página pública (sem login) com o termo vigente. É o link de privacidade exigido pelo login com Google. */
export default function Privacidade() {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight text-navy">{TERMO_TITULO}</h1>
      <div className="mt-6 space-y-4 text-sm leading-relaxed text-ink-secondary">
        {TERMO_PARAGRAFOS.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      <p className="mt-8 text-sm">
        <Link href="/login" className="font-medium text-petrol-text underline underline-offset-4 hover:text-navy">
          Ir para a tela de entrada
        </Link>
      </p>
    </>
  );
}
