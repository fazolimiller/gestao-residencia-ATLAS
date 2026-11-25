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

function CamposDoProjeto({ v, comSituacao }: { v: ValoresProjeto; comSituacao: boolean }) {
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
        <Campo rotulo="Prazo previsto (opcional)" id="prazo" type="date" defaultValue={v.prazo} />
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
  usuarioId,
  hoje,
}: {
  pessoas: PessoaOpcao[];
  perfil: "COORDINATOR" | "PRECEPTOR" | "RESIDENT";
  usuarioId: string;
  hoje: string;
}) {
  const [estado, aoEnviar, pendente] = useFormulario(criarProjeto);
  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4">
      <CamposDoProjeto
        v={{ titulo: "", descricao: "", tipo: "CASE_REPORT", tipoOutro: "", inicio: hoje, prazo: "", situacao: "ACTIVE" }}
        comSituacao={false}
      />
      <div className="rounded-2xl border border-line bg-bg/60 p-4">
        <h3 className="mb-3 text-sm font-semibold text-navy">Equipe</h3>
        <p className="mb-3 text-xs text-ink-muted">
          {perfil === "RESIDENT" && "Você será o responsável pelo trabalho. Escolha o orientador e quem mais participa."}
          {perfil === "PRECEPTOR" && "Você será o orientador. Escolha o residente responsável e quem mais participa."}
          {perfil === "COORDINATOR" && "Escolha o residente responsável. Se não indicar um orientador, você orienta."}
        </p>
        <SeletorEquipe
          pessoas={pessoas}
          escolheResponsavel={perfil !== "RESIDENT"}
          escolheOrientador={perfil !== "PRECEPTOR"}
          orientadorPadraoEuMesmo={perfil === "COORDINATOR"}
          excluirIds={perfil === "COORDINATOR" ? [] : [usuarioId]}
          sufixo="novo"
        />
      </div>
      <Mensagens estado={estado} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Criando..." : "Criar trabalho"}</BotaoPrimario>
    </form>
  );
}

export function FormularioEditarProjeto({ projetoId, valores }: { projetoId: string; valores: ValoresProjeto }) {
  const [estado, aoEnviar, pendente] = useFormulario(atualizarProjeto.bind(null, projetoId));
  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4">
      <CamposDoProjeto v={valores} comSituacao />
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
