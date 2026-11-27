"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ExternalLink, FileText, Link2, Pencil } from "lucide-react";
import { editarDocumento, enviarDocumento, excluirDocumento, substituirDocumento } from "@/server/documentos-acoes";
import { useFormulario } from "@/lib/use-formulario";
import { TEXTO_ACEITOS, type TipoVisual } from "@/lib/cientifico/arquivos";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { AreaTexto, BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

export type DocumentoTela = {
  id: string;
  titulo: string;
  descricao: string | null;
  tipo: "FILE" | "LINK";
  /** Link externo (só em documentos do tipo link). */
  url: string | null;
  nomeArquivo: string | null;
  tamanho: string | null;
  responsavel: string;
  /** dd/mm/aaaa */
  atualizado: string;
  podeEditar: boolean;
  podeApagar: boolean;
  /** Tipo para o ícone colorido (PDF, DOC, LINK...). */
  tipoVisual: TipoVisual;
};

const AVISO_LGPD =
  "Anonimize os dados de pacientes antes de enviar: use iniciais e retire nome, prontuário e imagens identificáveis.";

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

/** Escolha entre enviar arquivo e informar link, com os campos de cada um. */
function CamposDeConteudo({ sufixo }: { sufixo: string }) {
  const [modo, setModo] = useState<"arquivo" | "link">("arquivo");
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-sm font-medium text-navy">Conteúdo</legend>
      <div className="flex flex-wrap gap-4 text-sm text-ink">
        <label className="flex min-h-9 items-center gap-2">
          <input type="radio" name="modo" value="arquivo" checked={modo === "arquivo"} onChange={() => setModo("arquivo")} />
          Enviar arquivo
        </label>
        <label className="flex min-h-9 items-center gap-2">
          <input type="radio" name="modo" value="link" checked={modo === "link"} onChange={() => setModo("link")} />
          Link externo (arquivos grandes ou edição em conjunto)
        </label>
      </div>
      {modo === "arquivo" ? (
        <div>
          <label htmlFor={`arquivo-${sufixo}`} className="block text-sm font-medium text-navy">
            Arquivo ({TEXTO_ACEITOS}; até 20 MB)
          </label>
          <input
            id={`arquivo-${sufixo}`}
            name="arquivo"
            type="file"
            required
            accept=".pdf,.docx,.doc,.xlsx,.xls,.pptx,.ppt,.png,.jpg,.jpeg"
            className="mt-1.5 block w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-active file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-petrol-text"
          />
        </div>
      ) : (
        <Campo rotulo="Link (https://...)" id={`link`} type="url" placeholder="https://drive.google.com/..." required />
      )}
    </fieldset>
  );
}

/** Envio de documento novo para um trabalho, produção, pasta da Biblioteca ou de Modelos. */
export function EnvioDocumento({
  projetoId,
  producaoId,
  pastaId,
  rotuloBotao = "Enviar documento",
  arquivoInicial,
  aoEnviar: depoisDeEnviar,
}: {
  projetoId?: string;
  producaoId?: string;
  pastaId?: string;
  rotuloBotao?: string;
  /** Arquivo já escolhido (por exemplo, arrastado para a pasta). */
  arquivoInicial?: File;
  /** Chamado depois de um envio bem-sucedido. */
  aoEnviar?: () => void;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const campo = formulario.current?.querySelector<HTMLInputElement>('input[type="file"]');
    if (!campo || !arquivoInicial) return;
    const dt = new DataTransfer();
    dt.items.add(arquivoInicial);
    campo.files = dt.files;
  }, [arquivoInicial]);
  const [estado, aoEnviar, pendente] = useFormulario(async (anterior, dados) => {
    const r = await enviarDocumento(anterior, dados);
    if (r.ok) {
      formulario.current?.reset();
      depoisDeEnviar?.();
    }
    return r;
  });
  const sufixo = `${projetoId ?? ""}${producaoId ?? ""}${pastaId ?? ""}`;
  return (
    <form ref={formulario} onSubmit={aoEnviar} className="flex flex-col gap-3" encType="multipart/form-data">
      {projetoId && <input type="hidden" name="projetoId" value={projetoId} />}
      {producaoId && <input type="hidden" name="producaoId" value={producaoId} />}
      {pastaId && <input type="hidden" name="pastaId" value={pastaId} />}
      <Campo rotulo="Título (opcional; por padrão, o nome do arquivo)" id="titulo" />
      <CamposDeConteudo sufixo={sufixo} />
      <AreaTexto rotulo="Descrição (opcional)" id="descricao" rows={2} />
      <p className="rounded-xl bg-warning/10 px-3.5 py-2.5 text-xs font-medium text-warning">{AVISO_LGPD}</p>
      <Mensagens erro={estado.erro} ok={estado.ok} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Enviando..." : rotuloBotao}</BotaoPrimario>
    </form>
  );
}

export function PainelDoDocumento({ doc, aoFechar }: { doc: DocumentoTela; aoFechar: () => void }) {
  const [estadoEdicao, aoEnviarEdicao, pendenteEdicao] = useFormulario(editarDocumento.bind(null, doc.id));
  const [estadoTroca, aoEnviarTroca, pendenteTroca] = useFormulario(async (anterior, dados) => {
    const r = await substituirDocumento(doc.id, anterior, dados);
    if (r.ok) aoFechar();
    return r;
  });
  return (
    <div className="mt-3 grid gap-4 rounded-xl border border-line bg-bg/60 p-4 lg:grid-cols-2">
      <form onSubmit={aoEnviarEdicao} className="flex flex-col gap-3">
        <h4 className="text-sm font-semibold text-navy">Dados do documento</h4>
        <Campo rotulo="Título" id={`titulo-${doc.id}`} name="titulo" defaultValue={doc.titulo} required />
        <AreaTexto rotulo="Descrição" id={`descricao-${doc.id}`} name="descricao" rows={2} defaultValue={doc.descricao ?? ""} />
        <Mensagens erro={estadoEdicao.erro} ok={estadoEdicao.ok} />
        <BotaoPrimario pendente={pendenteEdicao}>Salvar dados</BotaoPrimario>
      </form>
      <form onSubmit={aoEnviarTroca} className="flex flex-col gap-3" encType="multipart/form-data">
        <h4 className="text-sm font-semibold text-navy">Substituir o conteúdo</h4>
        <p className="text-xs text-ink-muted">A versão anterior não é guardada: só a mais nova fica disponível.</p>
        <CamposDeConteudo sufixo={`troca-${doc.id}`} />
        <p className="rounded-xl bg-warning/10 px-3.5 py-2.5 text-xs font-medium text-warning">{AVISO_LGPD}</p>
        <Mensagens erro={estadoTroca.erro} ok={estadoTroca.ok} />
        <BotaoPrimario pendente={pendenteTroca}>{pendenteTroca ? "Enviando..." : "Substituir"}</BotaoPrimario>
      </form>
    </div>
  );
}

export function ListaDocumentos({ docs, vazio = "Nenhum documento ainda." }: { docs: DocumentoTela[]; vazio?: string }) {
  const [aberto, setAberto] = useState<string | null>(null);
  if (docs.length === 0) return <p className="text-sm text-ink-muted">{vazio}</p>;

  return (
    <ul className="divide-y divide-line">
      {docs.map((d) => (
        <li key={d.id} className="py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-active text-petrol-text" aria-hidden="true">
                {d.tipo === "LINK" ? <Link2 size={18} /> : <FileText size={18} />}
              </span>
              <div className="min-w-0">
                <div className="break-words font-medium text-navy">{d.titulo}</div>
                <div className="text-xs text-ink-muted">
                  {d.tipo === "LINK" ? "Link externo" : `${d.nomeArquivo ?? "Arquivo"}${d.tamanho ? ` · ${d.tamanho}` : ""}`}
                  {" · "}Responsável: {d.responsavel} · Atualizado em {d.atualizado}
                </div>
                {d.descricao && <div className="mt-0.5 text-xs text-ink-secondary">{d.descricao}</div>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {d.tipo === "LINK" && d.url ? (
                <a
                  href={d.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-navy px-3 py-1.5 text-xs font-medium text-navy hover:bg-bg"
                >
                  <ExternalLink size={14} aria-hidden="true" />
                  Abrir link
                  <span className="sr-only"> de {d.titulo} (abre em nova aba)</span>
                </a>
              ) : (
                <a
                  href={`/cientifico/documentos/${d.id}/arquivo`}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-navy px-3 py-1.5 text-xs font-medium text-navy hover:bg-bg"
                >
                  <Download size={14} aria-hidden="true" />
                  Baixar
                  <span className="sr-only"> {d.titulo}</span>
                </a>
              )}
              {d.podeEditar && (
                <button
                  type="button"
                  onClick={() => setAberto(aberto === d.id ? null : d.id)}
                  aria-expanded={aberto === d.id}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-bg"
                >
                  <Pencil size={14} aria-hidden="true" />
                  Editar ou substituir
                </button>
              )}
              {d.podeApagar && (
                <BotaoAcao
                  acao={excluirDocumento.bind(null, d.id)}
                  rotulo="Apagar"
                  variante="discreto"
                  perigo
                  tituloConfirmacao="Apagar o documento?"
                  confirmacao={`"${d.titulo}" será apagado e não poderá ser recuperado.`}
                />
              )}
            </div>
          </div>
          {aberto === d.id && <PainelDoDocumento doc={d} aoFechar={() => setAberto(null)} />}
        </li>
      ))}
    </ul>
  );
}
