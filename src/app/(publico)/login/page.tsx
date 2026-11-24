import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { obterUsuario } from "@/lib/auth/sessao";
import { FormularioLogin } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

export default async function Login() {
  if (await obterUsuario()) redirect("/");
  return (
    <>
      <h1 className="text-xl font-semibold text-navy">Entrar</h1>
      <p className="mb-5 mt-1 text-sm text-ink-secondary">
        Use o e-mail e a senha fornecidos pela coordenação.
      </p>
      <FormularioLogin />
    </>
  );
}
