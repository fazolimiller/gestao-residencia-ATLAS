"use client";

import { useFormulario } from "@/lib/use-formulario";
import { useState } from "react";
import { criarUsuario } from "@/server/usuarios-acoes";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

const SELECT =
  "mt-1 block w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink";

export function FormularioNovoUsuario() {
  const [estado, acao, pendente] = useFormulario(criarUsuario, {});
  const [perfil, setPerfil] = useState("RESIDENT");

  return (
    <form onSubmit={acao} className="flex flex-col gap-4">
      <Campo rotulo="Nome completo" id="nome" type="text" autoComplete="off" required />
      <Campo rotulo="E-mail" id="email" type="email" autoComplete="off" required />
      <div>
        <label htmlFor="perfil" className="block text-sm font-medium text-navy">Perfil</label>
        <select
          id="perfil"
          name="perfil"
          value={perfil}
          onChange={(e) => setPerfil(e.target.value)}
          className={SELECT}
        >
          <option value="RESIDENT">Residente</option>
          <option value="PRECEPTOR">Preceptor</option>
          <option value="COORDINATOR">Coordenador</option>
        </select>
      </div>
      {perfil === "RESIDENT" && (
        <>
          <div>
            <label htmlFor="ano" className="block text-sm font-medium text-navy">Ano da residência</label>
            <select id="ano" name="ano" defaultValue="ME1" className={SELECT}>
              <option value="ME1">ME1</option>
              <option value="ME2">ME2</option>
              <option value="ME3">ME3</option>
            </select>
          </div>
          <Campo rotulo="Data de início da residência" id="inicio" type="date" required />
        </>
      )}
      <Erro mensagem={estado.erro} />
      {estado.ok && (
        <div role="status" className="rounded-md border border-success/30 bg-success/5 px-3 py-2 text-sm text-success">
          <p>{estado.ok}</p>
          {estado.senhaTemporaria && (
            <p className="mt-2 rounded-md bg-active px-2 py-1 font-mono text-base text-navy">
              {estado.senhaTemporaria}
            </p>
          )}
        </div>
      )}
      <BotaoPrimario pendente={pendente}>{pendente ? "Criando..." : "Criar conta"}</BotaoPrimario>
    </form>
  );
}
