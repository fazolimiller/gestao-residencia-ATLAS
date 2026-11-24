import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { obterUsuario } from "@/lib/auth/sessao";
import { TERMO_PARAGRAFOS, TERMO_TITULO } from "@/lib/termo";
import { FormularioPrimeiroAcesso } from "./formulario";

export const metadata: Metadata = { title: "Primeiro acesso" };

export default async function PrimeiroAcesso() {
  const usuario = await obterUsuario();
  if (!usuario) redirect("/login");
  if (!usuario.trocarSenha && usuario.termoAceito) redirect("/");

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight text-navy">Primeiro acesso</h1>
      <p className="mb-6 mt-2 text-sm leading-relaxed text-ink-secondary">
        {usuario.trocarSenha
          ? "Defina sua senha pessoal e aceite o termo para continuar."
          : "O termo foi atualizado. Leia e aceite para continuar."}
      </p>
      <h2 className="mb-3 text-sm font-semibold text-navy">{TERMO_TITULO}</h2>
      <FormularioPrimeiroAcesso exigeSenha={usuario.trocarSenha} termo={TERMO_PARAGRAFOS} />
    </>
  );
}
