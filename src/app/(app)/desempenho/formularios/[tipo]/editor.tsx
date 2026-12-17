"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  LIMITES,
  aceitaPerguntaAberta,
  type ConteudoFormulario,
  type TipoFormulario,
  type TipoPergunta,
} from "@/lib/desempenho/formularios";
import {
  descartarRascunhoFormulario,
  publicarRascunhoFormulario,
  salvarRascunhoFormulario,
} from "@/server/desempenho-acoes";
import { FormularioLikert } from "@/components/desempenho/formulario-likert";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { Erro } from "@/components/ui/campos";

type PerguntaEditavel = { chave: number; tipo: TipoPergunta; titulo: string; descricao: string; secao: string };

/** Só o Feedback tem perguntas abertas (e a escala de 1 a 5); a Avaliação vai de 1 a 10. */
const ROTULO_TIPO_PERGUNTA: Record<TipoPergunta, string> = {
  nota: "Nota de 1 a 5",
  aberta: "Aberta (texto)",
};

const CLASSE_CAMPO =
  "mt-1.5 block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted";

let contador = 0;
const novaChave = () => ++contador;

function paraEditaveis(c: ConteudoFormulario): PerguntaEditavel[] {
  return c.perguntas.map((p) => ({
    chave: novaChave(),
    tipo: p.tipo,
    titulo: p.titulo,
    descricao: p.descricao ?? "",
    secao: p.secao ?? "",
  }));
}

export function EditorFormulario({
  tipo,
  inicial,
  publicada,
  temRascunho,
  proximoNumero,
}: {
  tipo: TipoFormulario;
  inicial: ConteudoFormulario;
  /** Versão em uso: o editor volta a ela quando o rascunho é descartado. */
  publicada: ConteudoFormulario | null;
  temRascunho: boolean;
  proximoNumero: number;
}) {
  const [titulo, setTitulo] = useState(inicial.titulo);
  const [instrucoes, setInstrucoes] = useState(inicial.instrucoes ?? "");
  const comAbertas = aceitaPerguntaAberta(tipo);
  const [permiteComentario, setPermiteComentario] = useState(inicial.permiteComentario);
  const [perguntas, setPerguntas] = useState<PerguntaEditavel[]>(() => paraEditaveis(inicial));
  const [alterado, setAlterado] = useState(false);
  const [resultado, setResultado] = useState<{ erro?: string; ok?: string } | null>(null);
  const [salvando, iniciar] = useTransition();

  function mudar<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v);
      setAlterado(true);
      setResultado(null);
    };
  }
  const mudarPerguntas = mudar(setPerguntas);

  function atualizarPergunta(chave: number, campo: "titulo" | "descricao" | "tipo" | "secao", valor: string) {
    mudarPerguntas(perguntas.map((p) => (p.chave === chave ? { ...p, [campo]: valor } : p)));
  }
  function mover(indice: number, delta: -1 | 1) {
    const lista = [...perguntas];
    const [item] = lista.splice(indice, 1);
    lista.splice(indice + delta, 0, item);
    mudarPerguntas(lista);
  }

  function carregar(c: ConteudoFormulario) {
    setTitulo(c.titulo);
    setInstrucoes(c.instrucoes ?? "");
    setPermiteComentario(c.permiteComentario);
    setPerguntas(paraEditaveis(c));
    setAlterado(false);
  }

  async function descartar() {
    const r = await descartarRascunhoFormulario(tipo);
    if (!r.erro && publicada) {
      carregar(publicada);
      setResultado({ ok: "Rascunho descartado. O editor voltou à versão em uso." });
    }
    return r;
  }

  function salvar() {
    iniciar(async () => {
      const r = await salvarRascunhoFormulario(tipo, {
        titulo,
        instrucoes,
        permiteComentario,
        perguntas: perguntas.map(({ tipo: tp, titulo: t, descricao: d, secao: sc }) => ({
          tipo: tp,
          titulo: t,
          descricao: d,
          secao: sc,
        })),
      });
      setResultado(r);
      if (!r.erro) setAlterado(false);
    });
  }

  const previa: ConteudoFormulario = {
    titulo: titulo.trim() || "(sem título)",
    instrucoes: instrucoes.trim() || null,
    permiteComentario,
    perguntas: perguntas.map((p) => ({
      tipo: p.tipo,
      titulo: p.titulo.trim() || "(sem título)",
      descricao: p.descricao,
      secao: p.secao.trim() || null,
    })),
  };

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section aria-labelledby="titulo-editor" className="rounded-2xl border border-line bg-surface p-6 shadow-card">
        <h2 id="titulo-editor" className="text-base font-semibold tracking-tight text-navy">
          Rascunho da versão {proximoNumero}
        </h2>

        <div className="mt-4 flex flex-col gap-4">
          <div>
            <label htmlFor="f-titulo" className="block text-sm font-medium text-navy">
              Título do formulário
            </label>
            <input
              id="f-titulo"
              value={titulo}
              maxLength={LIMITES.titulo.max}
              onChange={(e) => mudar(setTitulo)(e.target.value)}
              className={CLASSE_CAMPO}
            />
          </div>
          <div>
            <label htmlFor="f-instrucoes" className="block text-sm font-medium text-navy">
              Instruções (opcional)
            </label>
            <textarea
              id="f-instrucoes"
              rows={3}
              value={instrucoes}
              maxLength={LIMITES.instrucoes.max}
              onChange={(e) => mudar(setInstrucoes)(e.target.value)}
              className={CLASSE_CAMPO}
            />
          </div>

          <div>
            <h3 className="text-sm font-semibold text-navy">
              {comAbertas ? "Perguntas (nota de 1 a 5 ou abertas)" : "Perguntas (nota de 1 a 10)"}
            </h3>
            <p className="text-xs text-ink-muted">
              Na descrição, a primeira linha aparece como texto e as seguintes, como itens. Perguntas seguidas com a
              mesma seção aparecem juntas sob o título da seção.
              {comAbertas &&
                " As perguntas de nota vão de Nunca a Sempre, com a opção N/A (Não observei); as abertas são opcionais para quem responde."}
            </p>
            <ol className="mt-3 flex flex-col gap-3">
              {perguntas.map((p, i) => (
                <li key={p.chave} className="rounded-xl border border-line p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                      Pergunta {i + 1}
                      {comAbertas && <span className="normal-case tracking-normal"> · {ROTULO_TIPO_PERGUNTA[p.tipo]}</span>}
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => mover(i, -1)}
                        disabled={i === 0}
                        aria-label={`Subir a pergunta ${i + 1}`}
                        className="rounded-lg p-1.5 text-ink-secondary hover:bg-bg hover:text-navy disabled:opacity-30"
                      >
                        <ArrowUp size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => mover(i, 1)}
                        disabled={i === perguntas.length - 1}
                        aria-label={`Descer a pergunta ${i + 1}`}
                        className="rounded-lg p-1.5 text-ink-secondary hover:bg-bg hover:text-navy disabled:opacity-30"
                      >
                        <ArrowDown size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => mudarPerguntas(perguntas.filter((x) => x.chave !== p.chave))}
                        aria-label={`Remover a pergunta ${i + 1}`}
                        className="rounded-lg p-1.5 text-ink-secondary hover:bg-danger/10 hover:text-danger"
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  {comAbertas && (
                    <fieldset className="mt-2">
                      <legend className="text-sm font-medium text-navy">Tipo da pergunta {i + 1}</legend>
                      <div className="mt-1.5 inline-flex rounded-lg border border-line p-0.5">
                        {(["nota", "aberta"] as const).map((t) => (
                          <label
                            key={t}
                            className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-navy has-[:checked]:bg-navy has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-petrol"
                          >
                            <input
                              type="radio"
                              name={`p-tipo-${p.chave}`}
                              value={t}
                              checked={p.tipo === t}
                              onChange={() => atualizarPergunta(p.chave, "tipo", t)}
                              className="sr-only"
                            />
                            {ROTULO_TIPO_PERGUNTA[t]}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  <label htmlFor={`p-secao-${p.chave}`} className="mt-3 block text-sm font-medium text-navy">
                    Seção da pergunta {i + 1} (opcional)
                  </label>
                  <input
                    id={`p-secao-${p.chave}`}
                    value={p.secao}
                    maxLength={LIMITES.secao.max}
                    onChange={(e) => atualizarPergunta(p.chave, "secao", e.target.value)}
                    className={CLASSE_CAMPO}
                  />
                  <label htmlFor={`p-titulo-${p.chave}`} className="mt-3 block text-sm font-medium text-navy">
                    Título da pergunta {i + 1}
                  </label>
                  <input
                    id={`p-titulo-${p.chave}`}
                    value={p.titulo}
                    maxLength={LIMITES.tituloPergunta.max}
                    onChange={(e) => atualizarPergunta(p.chave, "titulo", e.target.value)}
                    className={CLASSE_CAMPO}
                  />
                  <label htmlFor={`p-desc-${p.chave}`} className="mt-3 block text-sm font-medium text-navy">
                    Descrição da pergunta {i + 1} (opcional)
                  </label>
                  <textarea
                    id={`p-desc-${p.chave}`}
                    rows={5}
                    value={p.descricao}
                    maxLength={LIMITES.descricaoPergunta.max}
                    onChange={(e) => atualizarPergunta(p.chave, "descricao", e.target.value)}
                    className={CLASSE_CAMPO}
                  />
                </li>
              ))}
            </ol>
            {perguntas.length < LIMITES.perguntas.max && (
              <button
                type="button"
                onClick={() =>
                  mudarPerguntas([
                    ...perguntas,
                    // A nova pergunta começa na seção da última.
                    { chave: novaChave(), tipo: "nota", titulo: "", descricao: "", secao: perguntas.at(-1)?.secao ?? "" },
                  ])
                }
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-2 text-sm text-ink-secondary hover:border-petrol hover:text-petrol-text"
              >
                <Plus size={16} aria-hidden="true" />
                Adicionar pergunta
              </button>
            )}
          </div>

          {!comAbertas && (
            <label className="flex items-center gap-2 text-sm text-navy">
              <input
                type="checkbox"
                checked={permiteComentario}
                onChange={(e) => mudar(setPermiteComentario)(e.target.checked)}
                className="h-4 w-4 accent-petrol"
              />
              Incluir campo de comentário opcional no fim
            </label>
          )}

          <div aria-live="polite">
            <Erro mensagem={resultado?.erro} />
            {resultado?.ok && (
              <p role="status" className="text-sm text-success">
                {resultado.ok}
              </p>
            )}
            {alterado && !resultado && (
              <p className="text-xs text-warning">Há alterações não salvas.</p>
            )}
          </div>

          <div className="flex flex-wrap items-start gap-3 border-t border-line pt-4">
            <button
              type="button"
              onClick={salvar}
              disabled={salvando || !alterado}
              className="rounded-xl border border-navy px-4 py-2 text-sm font-semibold text-navy hover:bg-bg disabled:opacity-50"
            >
              {salvando ? "Salvando..." : "Salvar rascunho"}
            </button>
            {temRascunho && !alterado && (
              <BotaoAcao
                acao={publicarRascunhoFormulario.bind(null, tipo)}
                rotulo={`Publicar versão ${proximoNumero}`}
                variante="primario"
                tituloConfirmacao={`Publicar a versão ${proximoNumero}?`}
                confirmacao={`Ela passa a valer nas próximas rodadas abertas (${tipo === "EVALUATION" ? "quadrimestres" : "semestres"}). As rodadas já abertas continuam com a versão que usavam, e uma versão publicada não pode mais ser alterada.`}
              />
            )}
            {temRascunho && (
              <BotaoAcao
                acao={descartar}
                rotulo="Descartar rascunho"
                variante="discreto"
                perigo
                tituloConfirmacao="Descartar o rascunho?"
                confirmacao="As alterações não publicadas serão perdidas. A versão em uso continua valendo."
              />
            )}
          </div>
          {temRascunho && alterado && (
            <p className="text-xs text-ink-muted">Salve o rascunho para poder publicá-lo.</p>
          )}
        </div>
      </section>

      <section
        aria-labelledby="titulo-previa"
        className="rounded-2xl border border-line bg-surface p-6 shadow-card xl:sticky xl:top-6 xl:self-start"
      >
        <h2 id="titulo-previa" className="mb-4 text-xs font-semibold uppercase tracking-wide text-ink-muted">
          Pré-visualização (como quem responde vê)
        </h2>
        <FormularioLikert tipo={tipo} conteudo={previa} previa prefixo="previa" />
      </section>
    </div>
  );
}
