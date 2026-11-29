import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { loginGoogleAtivo } from "@/lib/auth/auth";
import { mensagemErroGoogle } from "@/lib/auth/google";
import { obterUsuario } from "@/lib/auth/sessao";
import { BotaoGoogle, FormularioLogin } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

export default async function Login({ searchParams }: PageProps<"/login">) {
  if (await obterUsuario()) redirect("/");
  const { error } = await searchParams;
  const erroGoogle = mensagemErroGoogle(typeof error === "string" ? error : undefined);
  return (
    <>
      <h1 className="mb-8 text-3xl font-semibold tracking-tight text-navy">Entrar</h1>
      <FormularioLogin />
      {loginGoogleAtivo && (
        <>
          <div className="my-6 flex items-center gap-3 text-xs text-ink-muted" aria-hidden="true">
            <span className="h-px flex-1 bg-line" />
            ou
            <span className="h-px flex-1 bg-line" />
          </div>
          <BotaoGoogle erroInicial={erroGoogle} />
        </>
      )}
      <p className="mt-8 text-center text-sm">
        <Link href="/privacidade" className="text-petrol-text underline underline-offset-4 hover:text-navy">
          Termo de uso e privacidade
        </Link>
      </p>
    </>
  );
}
