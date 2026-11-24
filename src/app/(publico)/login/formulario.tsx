"use client";

import { useFormulario } from "@/lib/use-formulario";
import { entrar } from "@/server/auth-acoes";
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
