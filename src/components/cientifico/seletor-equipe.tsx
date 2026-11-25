"use client";

import { useState } from "react";
import { CampoSelect } from "@/components/ui/campos";

export type PessoaOpcao = { id: string; nome: string; perfil: "COORDINATOR" | "PRECEPTOR" | "RESIDENT"; ano: string | null };

const ROTULO = { COORDINATOR: "Coordenação", PRECEPTOR: "Preceptor", RESIDENT: "Residente" } as const;

function descricao(p: PessoaOpcao) {
  return p.perfil === "RESIDENT" && p.ano ? `${p.nome} (${p.ano})` : `${p.nome} (${ROTULO[p.perfil]})`;
}

/**
 * Campos de equipe do trabalho: responsável (residente), orientador (preceptor ou coordenação) e colaboradores.
 * Quem cria já ocupa um dos papéis: o residente é o responsável e o preceptor é o orientador (esses campos não aparecem).
 */
export function SeletorEquipe({
  pessoas,
  escolheResponsavel,
  escolheOrientador,
  orientadorPadraoEuMesmo = false,
  inicial,
  excluirIds = [],
  sufixo,
}: {
  pessoas: PessoaOpcao[];
  escolheResponsavel: boolean;
  escolheOrientador: boolean;
  /** Coordenação: se o orientador ficar em branco, ela mesma orienta. */
  orientadorPadraoEuMesmo?: boolean;
  inicial?: { responsavelId?: string; orientadorId?: string; colaboradorIds?: string[] };
  /** Pessoas que já estão no trabalho por outro papel (quem está criando). */
  excluirIds?: string[];
  sufixo: string;
}) {
  const [busca, setBusca] = useState("");
  const residentes = pessoas.filter((p) => p.perfil === "RESIDENT");
  const orientadores = pessoas.filter((p) => p.perfil !== "RESIDENT");
  const candidatos = pessoas.filter((p) => !excluirIds.includes(p.id));
  const visiveis = candidatos.filter((p) => p.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  const marcados = new Set(inicial?.colaboradorIds ?? []);

  return (
    <div className="flex flex-col gap-4">
      {escolheResponsavel && (
        <CampoSelect
          rotulo="Residente responsável"
          id={`responsavelId`}
          defaultValue={inicial?.responsavelId ?? ""}
          required
          opcoes={[{ valor: "", rotulo: "Escolha o residente" }, ...residentes.map((p) => ({ valor: p.id, rotulo: descricao(p) }))]}
        />
      )}
      {escolheOrientador && (
        <CampoSelect
          rotulo="Orientador"
          id={`orientadorId`}
          defaultValue={inicial?.orientadorId ?? ""}
          required={!orientadorPadraoEuMesmo}
          ajuda="Preceptores e coordenação da instituição."
          opcoes={[
            { valor: "", rotulo: orientadorPadraoEuMesmo ? "Eu mesmo(a)" : "Escolha o orientador" },
            ...orientadores.map((p) => ({ valor: p.id, rotulo: descricao(p) })),
          ]}
        />
      )}

      <fieldset>
        <legend className="block text-sm font-medium text-navy">Colaboradores (opcional)</legend>
        <label htmlFor={`busca-colab-${sufixo}`} className="sr-only">
          Buscar colaborador
        </label>
        <input
          id={`busca-colab-${sufixo}`}
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar pelo nome"
          className="mt-1.5 block w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted"
        />
        <ul className="mt-2 max-h-48 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-surface">
          {candidatos.map((p) => (
            // Todos ficam no formulário (escondidos pelo filtro) para não perder as marcações ao buscar.
            <li key={p.id} hidden={!visiveis.includes(p)}>
              <label className="flex min-h-11 items-center gap-3 px-3.5 py-2 text-sm text-ink">
                <input type="checkbox" name="colaboradorIds" value={p.id} defaultChecked={marcados.has(p.id)} className="h-4 w-4" />
                {descricao(p)}
              </label>
            </li>
          ))}
          {visiveis.length === 0 && <li className="px-3.5 py-3 text-sm text-ink-muted">Ninguém encontrado.</li>}
        </ul>
      </fieldset>
    </div>
  );
}
