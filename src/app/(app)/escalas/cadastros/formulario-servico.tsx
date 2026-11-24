"use client";

import { useActionState } from "react";
import { criarServico } from "@/server/cadastros-acoes";
import { BotaoPrimario, Erro } from "@/components/ui/campos";
import { CamposServico } from "./campos-servico";

export function FormularioServico() {
  const [estado, acao, pendente] = useActionState(criarServico, {});
  return (
    <form action={acao} className="flex flex-col gap-4" key={estado.ok ?? "novo"}>
      <CamposServico prefixo="novo" />
      <Erro mensagem={estado.erro} />
      {estado.ok && (
        <p role="status" className="text-sm text-success">
          {estado.ok}
        </p>
      )}
      <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Cadastrar serviço"}</BotaoPrimario>
    </form>
  );
}
