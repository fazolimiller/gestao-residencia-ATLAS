"use client";

import { useFormulario } from "@/lib/use-formulario";
import { criarServico } from "@/server/cadastros-acoes";
import { BotaoPrimario, Erro } from "@/components/ui/campos";
import { CamposServico } from "./campos-servico";

export function FormularioServico() {
  const [estado, acao, pendente] = useFormulario(criarServico, {});
  return (
    <form onSubmit={acao} className="flex flex-col gap-4" key={estado.ok ?? "novo"}>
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
