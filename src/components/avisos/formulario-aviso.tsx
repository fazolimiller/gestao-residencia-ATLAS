"use client";

import { useState } from "react";
import { salvarAviso } from "@/server/avisos-acoes";
import { useFormulario } from "@/lib/use-formulario";
import { CATEGORIAS_AVISO } from "@/lib/avisos";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

const SELECT = "mt-1.5 block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink";

export type ValoresAviso = {
  id?: string;
  titulo: string;
  texto: string;
  categoria: string;
  dataEvento: string;
  publico: "ALL" | "YEAR" | "ROLE";
  ano: string;
  perfil: string;
  fixado: boolean;
  expiraEm: string;
};

export const AVISO_VAZIO: ValoresAviso = {
  titulo: "",
  texto: "",
  categoria: "Geral",
  dataEvento: "",
  publico: "ALL",
  ano: "ME1",
  perfil: "RESIDENT",
  fixado: false,
  expiraEm: "",
};

export function FormularioAviso({
  inicial = AVISO_VAZIO,
  aoSalvar,
}: {
  inicial?: ValoresAviso;
  /** Chamado após salvar com sucesso (ex.: fechar a edição). */
  aoSalvar?: () => void;
}) {
  const [estado, aoEnviar, pendente] = useFormulario(async (anterior, dados) => {
    const r = await salvarAviso(anterior, dados);
    if (r.ok) aoSalvar?.();
    return r;
  });
  const [publico, setPublico] = useState(inicial.publico);
  const sufixo = inicial.id ?? "novo";

  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4" key={inicial.id ? undefined : (estado.ok ?? "novo")}>
      {inicial.id && <input type="hidden" name="id" value={inicial.id} />}
      <Campo rotulo="Título" id={`titulo-${sufixo}`} name="titulo" defaultValue={inicial.titulo} maxLength={120} required />
      <div>
        <label htmlFor={`texto-${sufixo}`} className="block text-sm font-medium text-navy">Texto</label>
        <textarea
          id={`texto-${sufixo}`}
          name="texto"
          rows={5}
          maxLength={5000}
          defaultValue={inicial.texto}
          required
          className="mt-1.5 block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`categoria-${sufixo}`} className="block text-sm font-medium text-navy">Categoria</label>
          <select id={`categoria-${sufixo}`} name="categoria" defaultValue={inicial.categoria} className={SELECT}>
            {CATEGORIAS_AVISO.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <Campo
          rotulo="Data da prova ou evento (opcional)"
          id={`dataEvento-${sufixo}`}
          name="dataEvento"
          type="date"
          defaultValue={inicial.dataEvento}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`publico-${sufixo}`} className="block text-sm font-medium text-navy">Quem recebe</label>
          <select
            id={`publico-${sufixo}`}
            name="publico"
            value={publico}
            onChange={(e) => setPublico(e.target.value as ValoresAviso["publico"])}
            className={SELECT}
          >
            <option value="ALL">Todos</option>
            <option value="YEAR">Residentes de um ano</option>
            <option value="ROLE">Um perfil</option>
          </select>
        </div>
        {publico === "YEAR" && (
          <div>
            <label htmlFor={`ano-${sufixo}`} className="block text-sm font-medium text-navy">Ano da residência</label>
            <select id={`ano-${sufixo}`} name="ano" defaultValue={inicial.ano} className={SELECT}>
              <option value="ME1">ME1</option>
              <option value="ME2">ME2</option>
              <option value="ME3">ME3</option>
            </select>
          </div>
        )}
        {publico === "ROLE" && (
          <div>
            <label htmlFor={`perfil-${sufixo}`} className="block text-sm font-medium text-navy">Perfil</label>
            <select id={`perfil-${sufixo}`} name="perfil" defaultValue={inicial.perfil} className={SELECT}>
              <option value="RESIDENT">Residentes</option>
              <option value="PRECEPTOR">Preceptores</option>
              <option value="COORDINATOR">Coordenação</option>
            </select>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Campo
            rotulo="Expira em (opcional)"
            id={`expiraEm-${sufixo}`}
            name="expiraEm"
            type="date"
            defaultValue={inicial.expiraEm}
          />
          <p className="mt-1 text-xs text-ink-muted">Depois dessa data o aviso some para quem não é da coordenação.</p>
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink">
          <input type="checkbox" name="fixado" defaultChecked={inicial.fixado} className="h-4 w-4" />
          Fixar no topo da lista
        </label>
      </div>

      <Erro mensagem={estado.erro} />
      {estado.ok && <p role="status" className="text-sm text-success">{estado.ok}</p>}
      <BotaoPrimario pendente={pendente}>
        {pendente ? "Salvando..." : inicial.id ? "Salvar alterações" : "Publicar aviso"}
      </BotaoPrimario>
    </form>
  );
}
