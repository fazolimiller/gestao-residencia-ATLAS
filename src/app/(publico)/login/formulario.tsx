"use client";

import { Loader2 } from "lucide-react";
import { useFormulario } from "@/lib/use-formulario";
import { entrar, entrarComGoogle } from "@/server/auth-acoes";
import { BotaoPrimario, Campo, CampoSenha, Erro } from "@/components/ui/campos";

export function FormularioLogin() {
  const [estado, acao, pendente] = useFormulario(entrar, {});
  return (
    <form onSubmit={acao} className="flex flex-col gap-5">
      <Campo rotulo="E-mail" id="email" type="email" autoComplete="username" inputMode="email" required />
      <CampoSenha rotulo="Senha" id="senha" autoComplete="current-password" required />
      <Erro mensagem={estado.erro} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Entrando..." : "Entrar"}</BotaoPrimario>
    </form>
  );
}

/** Entrar com Google. Só funciona para quem a coordenação já cadastrou com o mesmo e-mail. */
export function BotaoGoogle({ erroInicial }: { erroInicial?: string }) {
  const [estado, acao, pendente] = useFormulario(entrarComGoogle, { erro: erroInicial });
  return (
    <form onSubmit={acao} className="flex flex-col gap-3">
      <Erro mensagem={estado.erro} />
      <button
        type="submit"
        disabled={pendente}
        className="flex w-full items-center justify-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm font-semibold text-navy shadow-card hover:border-ink-muted/40 disabled:opacity-70"
      >
        {pendente ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <LogoGoogle />}
        {pendente ? "Abrindo o Google..." : "Entrar com Google"}
      </button>
      <p className="text-center text-xs leading-relaxed text-ink-muted">
        Use a conta Google do e-mail cadastrado pela coordenação. Sua senha do Google é digitada no próprio Google.
      </p>
    </form>
  );
}

/** Marca "G" do Google, com as cores exigidas pelas diretrizes do botão de login do Google. */
function LogoGoogle() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
