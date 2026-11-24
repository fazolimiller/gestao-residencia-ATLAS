import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { obterUsuario } from "@/lib/auth/sessao";
import { FormularioLogin } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

export default async function Login() {
  if (await obterUsuario()) redirect("/");
  return (
    <>
      <h1 className="mb-5 text-xl font-semibold text-navy">Entrar</h1>
      <FormularioLogin />
    </>
  );
}
