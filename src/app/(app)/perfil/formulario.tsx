"use client";

import { useState } from "react";
import { useFormulario } from "@/lib/use-formulario";
import { AreaTexto, Campo, Erro } from "@/components/ui/campos";
import { mascararTelefone } from "@/lib/perfil";
import { salvarPerfil } from "@/server/perfil-acoes";

export type DadosPerfil = {
  nome: string;
  telefone: string;
  emergenciaNome: string;
  emergenciaTelefone: string;
  endereco: string;
};

function CampoTelefone({ rotulo, id, inicial, ajuda, proprio }: { rotulo: string; id: string; inicial: string; ajuda?: string; proprio: boolean }) {
  const [valor, setValor] = useState(inicial);
  return (
    <div>
      <Campo
        rotulo={rotulo}
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete={proprio && id === "telefone" ? "tel-national" : "off"}
        placeholder="(11) 91234-5678"
        value={valor}
        onChange={(e) => setValor(mascararTelefone(e.target.value))}
        aria-describedby={ajuda ? `${id}-ajuda` : undefined}
      />
      {ajuda && (
        <p id={`${id}-ajuda`} className="mt-1 text-xs text-ink-muted">
          {ajuda}
        </p>
      )}
    </div>
  );
}

/** `usuarioId`: só na tela da coordenação, para editar o perfil de outra pessoa. */
export function FormularioPerfil({ inicial, usuarioId }: { inicial: DadosPerfil; usuarioId?: string }) {
  const [estado, acao, pendente] = useFormulario(salvarPerfil, {});

  return (
    <form onSubmit={acao} className="flex flex-col gap-5">
      {usuarioId && <input type="hidden" name="usuarioId" value={usuarioId} />}
      <Campo rotulo="Nome completo" id="nome" type="text" autoComplete={usuarioId ? "off" : "name"} defaultValue={inicial.nome} required maxLength={120} />
      <CampoTelefone proprio={!usuarioId} rotulo="Telefone (WhatsApp)" id="telefone" inicial={inicial.telefone} ajuda="Com DDD. De preferência o número do WhatsApp." />

      <fieldset className="rounded-xl border border-line p-4">
        <legend className="px-1 text-sm font-semibold text-navy">Contato de emergência</legend>
        <div className="mt-1 grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Nome" id="emergenciaNome" type="text" autoComplete="off" defaultValue={inicial.emergenciaNome} maxLength={120} />
          <CampoTelefone proprio={!usuarioId} rotulo="Telefone (WhatsApp)" id="emergenciaTelefone" inicial={inicial.emergenciaTelefone} />
        </div>
      </fieldset>

      <AreaTexto
        rotulo="Endereço"
        id="endereco"
        rows={3}
        autoComplete={usuarioId ? "off" : "street-address"}
        defaultValue={inicial.endereco}
        maxLength={300}
        placeholder="Rua, número, complemento, bairro, cidade e CEP"
      />

      <Erro mensagem={estado.erro} />
      {estado.ok && (
        <p role="status" className="rounded-xl border border-success/30 bg-success/5 px-3.5 py-2.5 text-sm text-success">
          {estado.ok}
        </p>
      )}
      <div>
        <button
          type="submit"
          disabled={pendente}
          className="rounded-xl bg-navy px-5 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-navy/90 disabled:opacity-70"
        >
          {pendente ? "Salvando…" : "Salvar"}
        </button>
      </div>
    </form>
  );
}
