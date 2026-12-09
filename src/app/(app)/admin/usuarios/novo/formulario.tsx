"use client";

import { useFormulario } from "@/lib/use-formulario";
import { useState } from "react";
import { criarUsuario } from "@/server/usuarios-acoes";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";
import { isoParaBr } from "@/lib/datas";

const SELECT =
  "mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink";

const OPCOES_ACESSO = [
  {
    v: "google",
    rotulo: "Só Google",
    texto: "Entra com \"Entrar com Google\" e a senha do próprio Google. Sem senha no Atlas. O e-mail acima precisa ser o da conta Google.",
  },
  {
    v: "senha",
    rotulo: "E-mail e senha",
    texto: "Recebe uma senha temporária e a troca no primeiro acesso.",
  },
] as const;

export type MatrizOpcao = { id: string; nome: string; inicio: string };

export function FormularioNovoUsuario({ googleAtivo, matrizes }: { googleAtivo: boolean; matrizes: MatrizOpcao[] }) {
  const [estado, acao, pendente] = useFormulario(criarUsuario, {});
  const [perfil, setPerfil] = useState("RESIDENT");
  const [matrizId, setMatrizId] = useState("");
  const matriz = matrizes.find((m) => m.id === matrizId);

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
        <div>
          <label htmlFor="matriz" className="block text-sm font-medium text-navy">Matriz de escala</label>
          <select id="matriz" name="matriz" value={matrizId} onChange={(e) => setMatrizId(e.target.value)} aria-describedby="matriz-ajuda" className={SELECT}>
            <option value="">Sem matriz</option>
            {matrizes.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
          <p id="matriz-ajuda" className="mt-1 text-xs leading-relaxed text-ink-secondary">
            {matriz
              ? `A pessoa entra como R1 em ${isoParaBr(matriz.inicio)} e fica com toda a escala já feita na ${matriz.nome}, que sai da lista de matrizes.`
              : matrizes.length > 0
                ? "Para um R1 que já foi escalado numa matriz, escolha a matriz: a escala passa para a conta."
                : "Nenhuma matriz aberta. As matrizes de escala ficam em Usuários, abaixo da lista de contas."}
          </p>
        </div>
      )}
      {perfil === "RESIDENT" && !matriz && (
        <>
          <div>
            <label htmlFor="ano" className="block text-sm font-medium text-navy">Ano da residência</label>
            <select id="ano" name="ano" defaultValue="R1" className={SELECT}>
              <option value="R1">R1</option>
              <option value="R2">R2</option>
              <option value="R3">R3</option>
              <option value="E">Externo (de outro programa)</option>
            </select>
          </div>
          <Campo rotulo="Data de início da residência" id="inicio" type="date" required />
        </>
      )}
      {googleAtivo && (
        <fieldset>
          <legend className="block text-sm font-medium text-navy">Forma de acesso</legend>
          <div className="mt-1.5 flex flex-col gap-2">
            {OPCOES_ACESSO.map((o) => (
              <label
                key={o.v}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 has-[:checked]:border-navy has-[:checked]:bg-active"
              >
                <input type="radio" name="acesso" value={o.v} defaultChecked={o.v === "google"} className="mt-1 h-4 w-4" />
                <span>
                  <span className="block text-sm font-semibold text-navy">{o.rotulo}</span>
                  <span className="block text-xs leading-relaxed text-ink-secondary">{o.texto}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <Erro mensagem={estado.erro} />
      {estado.ok && (
        <div role="status" className="rounded-lg border border-success/30 bg-success/5 px-3 py-2 text-sm text-success">
          <p>{estado.ok}</p>
          {estado.senhaTemporaria && (
            <p className="mt-2 rounded-lg bg-active px-2 py-1 font-mono text-base text-navy">
              {estado.senhaTemporaria}
            </p>
          )}
        </div>
      )}
      <BotaoPrimario pendente={pendente}>{pendente ? "Criando..." : "Criar conta"}</BotaoPrimario>
    </form>
  );
}
