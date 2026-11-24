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
      <h1 className="text-xl font-semibold text-navy">Primeiro acesso</h1>
      <p className="mb-5 mt-1 text-sm text-ink-secondary">
        {usuario.trocarSenha
          ? "Defina sua senha pessoal e aceite o termo para continuar."
          : "O termo foi atualizado. Leia e aceite para continuar."}
      </p>
      <h2 className="mb-2 text-sm font-semibold text-navy">{TERMO_TITULO}</h2>
      <FormularioPrimeiroAcesso exigeSenha={usuario.trocarSenha} termo={TERMO_PARAGRAFOS} />
    </>
  );
}
