"use client";

import { useFormulario } from "@/lib/use-formulario";
import { entrar } from "@/server/auth-acoes";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

export function FormularioLogin() {
  const [estado, acao, pendente] = useFormulario(entrar, {});
  return (
    <form onSubmit={acao} className="flex flex-col gap-4">
      <Campo rotulo="E-mail" id="email" type="email" autoComplete="username" required />
      <Campo rotulo="Senha" id="senha" type="password" autoComplete="current-password" required />
      <Erro mensagem={estado.erro} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Entrando..." : "Entrar"}</BotaoPrimario>
    </form>
  );
}
