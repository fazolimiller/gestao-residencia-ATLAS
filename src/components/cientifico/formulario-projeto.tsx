"use client";

import { useState } from "react";
import { atualizarProjeto, criarProjeto, salvarEquipe, type EstadoCientifico } from "@/server/cientifico-acoes";
import { useFormulario } from "@/lib/use-formulario";
import { ROTULO_SITUACAO, ROTULO_TIPO_ESTUDO, TIPOS_ESTUDO } from "@/lib/cientifico/regras";
import { AreaTexto, BotaoPrimario, Campo, CampoSelect, Erro } from "@/components/ui/campos";
import { SeletorEquipe, type PessoaOpcao } from "./seletor-equipe";

const OPCOES_TIPO = TIPOS_ESTUDO.map((t) => ({ valor: t, rotulo: ROTULO_TIPO_ESTUDO[t] }));

export type ValoresProjeto = {
  titulo: string;
  descricao: string;
  tipo: string;
  tipoOutro: string;
  inicio: string;
  prazo: string;
  situacao: string;
};

function Mensagens({ estado }: { estado: EstadoCientifico }) {
  return (
    <>
      <Erro mensagem={estado.erro} />
      {estado.ok && (
        <p role="status" className="text-sm text-success">
          {estado.ok}
        </p>
      )}
    </>
  );
}

function CamposDoProjeto({ v, comSituacao, comPrazo }: { v: ValoresProjeto; comSituacao: boolean; comPrazo: boolean }) {
  const [tipo, setTipo] = useState(v.tipo);
  return (
    <>
      <Campo rotulo="Título" id="titulo" defaultValue={v.titulo} required />
      <AreaTexto rotulo="Descrição (opcional)" id="descricao" defaultValue={v.descricao} />
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoSelect
          rotulo="Tipo de estudo"
          id="tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value)}
          opcoes={OPCOES_TIPO}
        />
        {tipo === "OTHER" && (
          <Campo rotulo="Qual?" id="tipoOutro" defaultValue={v.tipoOutro} required />
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo rotulo="Data de início" id="inicio" type="date" defaultValue={v.inicio} required />
        {comPrazo ? (
          <Campo rotulo="Prazo previsto (opcional)" id="prazo" type="date" defaultValue={v.prazo} />
        ) : (
          <div>
            <span className="block text-sm font-medium text-navy">Prazo previsto</span>
            <p className="mt-1.5 rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink-secondary">
              {v.prazo ? v.prazo.split("-").reverse().join("/") : "Definido pela coordenação ou pelo orientador"}
            </p>
          </div>
        )}
        <div>
          <span className="block text-sm font-medium text-navy">Programa de residência</span>
          <p className="mt-1.5 rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink-secondary">Anestesiologia</p>
        </div>
      </div>
      {comSituacao && (
        <CampoSelect
          rotulo="Situação do trabalho"
          id="situacao"
          defaultValue={v.situacao}
          opcoes={(["ACTIVE", "SUSPENDED", "CANCELLED"] as const).map((s) => ({ valor: s, rotulo: ROTULO_SITUACAO[s] }))}
          ajuda="Suspenso ou cancelado não gera avisos de atraso."
        />
      )}
    </>
  );
}

/** Novo trabalho. O que a pessoa escolhe depende de quem ela é (residente, preceptor ou coordenação). */
export function FormularioNovoProjeto({
  pessoas,
  perfil,
  hoje,
}: {
  pessoas: PessoaOpcao[];
  perfil: "COORDINATOR" | "PRECEPTOR" | "RESIDENT";
  hoje: string;
}) {
  const [estado, aoEnviar, pendente] = useFormulario(criarProjeto);
  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4">
      <CamposDoProjeto
        v={{ titulo: "", descricao: "", tipo: "CASE_REPORT", tipoOutro: "", inicio: hoje, prazo: "", situacao: "ACTIVE" }}
        comSituacao={false}
        comPrazo={perfil !== "RESIDENT"}
      />
      <div className="rounded-2xl border border-line bg-bg/60 p-4">
        <h3 className="mb-3 text-sm font-semibold text-navy">Equipe</h3>
        <p className="text-xs text-ink-muted">
          {perfil === "RESIDENT" &&
            "Você será o autor e responsável pelo trabalho. Orientador e outros participantes são incluídos pela coordenação."}
          {perfil === "PRECEPTOR" && "Você será o orientador. Escolha o residente responsável; outros participantes são incluídos pela coordenação."}
          {perfil === "COORDINATOR" && "Escolha o residente responsável, o orientador (se não indicar, você orienta) e os colaboradores."}
        </p>
        {perfil !== "RESIDENT" && (
          <div className="mt-3">
            <SeletorEquipe
              pessoas={pessoas}
              escolheResponsavel
              escolheOrientador={perfil === "COORDINATOR"}
              escolheColaboradores={perfil === "COORDINATOR"}
              rotuloSemOrientador="Eu mesmo(a)"
              sufixo="novo"
            />
          </div>
        )}
      </div>
      <Mensagens estado={estado} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Criando..." : "Criar trabalho"}</BotaoPrimario>
    </form>
  );
}

export function FormularioEditarProjeto({
  projetoId,
  valores,
  podeDefinirPrazo,
}: {
  projetoId: string;
  valores: ValoresProjeto;
  podeDefinirPrazo: boolean;
}) {
  const [estado, aoEnviar, pendente] = useFormulario(atualizarProjeto.bind(null, projetoId));
  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4">
      <CamposDoProjeto v={valores} comSituacao comPrazo={podeDefinirPrazo} />
      <Mensagens estado={estado} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Salvar alterações"}</BotaoPrimario>
    </form>
  );
}

export function FormularioEquipe({
  projetoId,
  pessoas,
  inicial,
}: {
  projetoId: string;
  pessoas: PessoaOpcao[];
  inicial: { responsavelId: string; orientadorId: string; colaboradorIds: string[] };
}) {
  const [estado, aoEnviar, pendente] = useFormulario(salvarEquipe.bind(null, projetoId));
  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4">
      <SeletorEquipe pessoas={pessoas} escolheResponsavel escolheOrientador inicial={inicial} sufixo="equipe" />
      <Mensagens estado={estado} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Salvar equipe"}</BotaoPrimario>
    </form>
  );
}
