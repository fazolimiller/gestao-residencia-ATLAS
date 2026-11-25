"use client";

import { useRef, useState } from "react";
import { Pencil, Upload } from "lucide-react";
import { TEXTO_ACEITOS } from "@/lib/cientifico/arquivos";
import { comentar, excluirProducao, salvarCep, salvarProducao } from "@/server/cientifico-acoes";
import { useFormulario } from "@/lib/use-formulario";
import { AreaTexto, BotaoPrimario, Campo, CampoSelect, Erro } from "@/components/ui/campos";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { EnvioDocumento, ListaDocumentos, type DocumentoTela } from "./documentos";

function Mensagens({ erro, ok }: { erro?: string; ok?: string }) {
  return (
    <>
      <Erro mensagem={erro} />
      {ok && (
        <p role="status" className="text-sm text-success">
          {ok}
        </p>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Comitê de ética
// ---------------------------------------------------------------------------

export const ROTULO_RESULTADO_CEP = {
  SUBMITTED: "Submetido",
  PENDING_ISSUES: "Com pendência",
  APPROVED: "Aprovado",
  REJECTED: "Reprovado",
} as const;

export function FormularioCep({
  projetoId,
  inicial,
}: {
  projetoId: string;
  inicial: { protocolo: string; submissao: string; parecer: string; resultado: string };
}) {
  const [estado, aoEnviar, pendente] = useFormulario(salvarCep.bind(null, projetoId));
  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-3">
      <Campo rotulo="Número do protocolo (CAAE)" id="protocolo" defaultValue={inicial.protocolo} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Data da submissão" id="submissao" type="date" defaultValue={inicial.submissao} />
        <Campo rotulo="Data do parecer" id="parecer" type="date" defaultValue={inicial.parecer} />
      </div>
      <CampoSelect
        rotulo="Resultado"
        id="resultado"
        defaultValue={inicial.resultado}
        opcoes={[
          { valor: "", rotulo: "Ainda não submetido" },
          ...Object.entries(ROTULO_RESULTADO_CEP).map(([valor, rotulo]) => ({ valor, rotulo })),
        ]}
      />
      <Mensagens erro={estado.erro} ok={estado.ok} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Salvar dados do CEP"}</BotaoPrimario>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Comentários
// ---------------------------------------------------------------------------

export function FormularioComentario({ projetoId }: { projetoId: string }) {
  const formulario = useRef<HTMLFormElement>(null);
  const [estado, aoEnviar, pendente] = useFormulario(async (anterior, dados) => {
    const r = await comentar(projetoId, anterior, dados);
    if (r.ok) formulario.current?.reset();
    return r;
  });
  return (
    <form ref={formulario} onSubmit={aoEnviar} className="flex flex-col gap-3">
      <AreaTexto rotulo="Novo comentário" id="comentario" rows={3} required />
      <Mensagens erro={estado.erro} ok={estado.ok} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Publicando..." : "Publicar comentário"}</BotaoPrimario>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Produções (congressos e publicações)
// ---------------------------------------------------------------------------

export type ProducaoTela = {
  id: string;
  tipo: "CONGRESS" | "PUBLICATION";
  titulo: string;
  local: string;
  modalidade: string;
  situacao: "SUBMITTED" | "ACCEPTED" | "PRESENTED" | "PUBLISHED" | "REJECTED";
  /** aaaa-mm-dd */
  dataIso: string;
  /** dd/mm/aaaa */
  data: string;
  link: string;
  documentos: DocumentoTela[];
};

const ROTULO_SITUACAO_PRODUCAO = {
  SUBMITTED: "Submetido",
  ACCEPTED: "Aceito",
  PRESENTED: "Apresentado",
  PUBLISHED: "Publicado",
  REJECTED: "Recusado",
} as const;

const COR_SITUACAO = {
  SUBMITTED: "bg-warning/10 text-warning",
  ACCEPTED: "bg-active text-petrol-text",
  PRESENTED: "bg-success/10 text-success",
  PUBLISHED: "bg-success/10 text-success",
  REJECTED: "bg-danger/10 text-danger",
} as const;

function FormularioProducao({
  projetoId,
  inicial,
  aoSalvar,
}: {
  projetoId: string;
  inicial?: ProducaoTela;
  aoSalvar?: () => void;
}) {
  const [tipo, setTipo] = useState<string>(inicial?.tipo ?? "CONGRESS");
  const formulario = useRef<HTMLFormElement>(null);
  // Ids únicos na página (há outros formulários com "titulo", "link"...), para cada rótulo achar o seu campo.
  const ident = (campo: string) => `producao-${campo}-${inicial?.id ?? "nova"}`;
  const [estado, aoEnviar, pendente] = useFormulario(async (anterior, dados) => {
    const r = await salvarProducao(projetoId, anterior, dados);
    if (r.ok) {
      if (!inicial) formulario.current?.reset();
      aoSalvar?.();
    }
    return r;
  });
  return (
    <form ref={formulario} onSubmit={aoEnviar} className="flex flex-col gap-3">
      {inicial && <input type="hidden" name="id" value={inicial.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoSelect
          rotulo="Tipo"
          id={ident("tipo")}
          name="tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value)}
          opcoes={[
            { valor: "CONGRESS", rotulo: "Apresentação em congresso" },
            { valor: "PUBLICATION", rotulo: "Publicação em periódico" },
          ]}
        />
        <CampoSelect
          rotulo="Situação"
          id={ident("situacao")}
          name="situacao"
          defaultValue={inicial?.situacao ?? "SUBMITTED"}
          opcoes={Object.entries(ROTULO_SITUACAO_PRODUCAO).map(([valor, rotulo]) => ({ valor, rotulo }))}
        />
      </div>
      <Campo rotulo="Título do trabalho apresentado ou publicado" id={ident("titulo")} name="titulo" defaultValue={inicial?.titulo} required />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo
          rotulo={tipo === "CONGRESS" ? "Nome do evento" : "Periódico"}
          id={ident("local")}
          name="local"
          defaultValue={inicial?.local}
         
          required
        />
        {tipo === "CONGRESS" && (
          <Campo rotulo="Modalidade (pôster, oral...)" id={ident("modalidade")} name="modalidade" defaultValue={inicial?.modalidade} />
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Data" id={ident("data")} name="data" type="date" defaultValue={inicial?.dataIso} />
        <Campo rotulo="Link ou DOI (opcional)" id={ident("link")} name="link" defaultValue={inicial?.link} />
      </div>
      {!inicial && (
        <div>
          <label htmlFor="arquivo-producao" className="block text-sm font-medium text-navy">
            Arquivo (opcional: PDF do artigo, pôster ou apresentação; {TEXTO_ACEITOS}; até 20 MB)
          </label>
          <input
            id="arquivo-producao"
            name="arquivo"
            type="file"
            accept=".pdf,.docx,.doc,.xlsx,.xls,.pptx,.ppt,.png,.jpg,.jpeg"
            className="mt-1.5 block w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-active file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-petrol-text"
          />
          <p className="mt-1 text-xs text-ink-muted">Depois de registrar, você pode anexar mais arquivos ou links.</p>
        </div>
      )}
      <Mensagens erro={estado.erro} ok={estado.ok} />
      <BotaoPrimario pendente={pendente}>
        {pendente ? "Salvando..." : inicial ? "Salvar produção" : "Registrar produção"}
      </BotaoPrimario>
    </form>
  );
}

export function PainelProducoes({
  projetoId,
  producoes,
  podeEditar,
}: {
  projetoId: string;
  producoes: ProducaoTela[];
  podeEditar: boolean;
}) {
  // Painel aberto em cada produção: editar os dados ou anexar arquivo.
  const [aberto, setAberto] = useState<{ id: string; painel: "editar" | "anexar" } | null>(null);
  const alternar = (id: string, painel: "editar" | "anexar") =>
    setAberto(aberto?.id === id && aberto.painel === painel ? null : { id, painel });
  return (
    <div className="flex flex-col gap-4">
      {producoes.length === 0 && <p className="text-sm text-ink-muted">Nenhuma produção registrada ainda.</p>}
      {producoes.map((p) => (
        <article key={p.id} className="rounded-xl border border-line p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-medium text-navy">{p.titulo}</h3>
              <p className="text-xs text-ink-muted">
                {p.tipo === "CONGRESS" ? "Congresso" : "Publicação"} · {p.local}
                {p.modalidade ? ` · ${p.modalidade}` : ""}
                {p.data ? ` · ${p.data}` : ""}
              </p>
              {p.link && (
                <p className="mt-1 text-xs">
                  <a
                    href={/^https?:\/\//i.test(p.link) ? p.link : `https://doi.org/${p.link}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all font-medium text-petrol-text underline"
                  >
                    {p.link}
                  </a>
                </p>
              )}
            </div>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${COR_SITUACAO[p.situacao]}`}>
              {ROTULO_SITUACAO_PRODUCAO[p.situacao]}
            </span>
          </div>
          <div className="mt-3">
            <ListaDocumentos docs={p.documentos} vazio="Nenhum arquivo anexado (por exemplo, o PDF do artigo ou a apresentação)." />
          </div>
          {podeEditar && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => alternar(p.id, "anexar")}
                aria-expanded={aberto?.id === p.id && aberto.painel === "anexar"}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-navy px-3 py-1.5 text-xs font-medium text-navy hover:bg-bg"
              >
                <Upload size={14} aria-hidden="true" />
                Anexar arquivo
              </button>
              <button
                type="button"
                onClick={() => alternar(p.id, "editar")}
                aria-expanded={aberto?.id === p.id && aberto.painel === "editar"}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-bg"
              >
                <Pencil size={14} aria-hidden="true" />
                Editar produção
              </button>
              <BotaoAcao
                acao={excluirProducao.bind(null, projetoId, p.id)}
                rotulo="Excluir produção"
                variante="discreto"
                perigo
                tituloConfirmacao="Excluir a produção?"
                confirmacao="A produção e os arquivos anexados serão apagados."
              />
            </div>
          )}
          {podeEditar && aberto?.id === p.id && (
            <div className="mt-3 rounded-xl border border-line bg-bg/60 p-4">
              {aberto.painel === "editar" ? (
                <FormularioProducao projetoId={projetoId} inicial={p} aoSalvar={() => setAberto(null)} />
              ) : (
                <>
                  <h4 className="mb-2 text-sm font-semibold text-navy">Anexar arquivo a esta produção</h4>
                  <EnvioDocumento projetoId={projetoId} producaoId={p.id} rotuloBotao="Anexar" />
                </>
              )}
            </div>
          )}
        </article>
      ))}

      {podeEditar && (
        <details className="rounded-xl border border-line">
          <summary className="flex min-h-11 items-center px-4 py-2 text-sm font-medium text-petrol-text">Registrar nova produção</summary>
          <div className="border-t border-line p-4">
            <FormularioProducao projetoId={projetoId} />
          </div>
        </details>
      )}
    </div>
  );
}
