"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Clock, Pin } from "lucide-react";
import { salvarAvisoAutomatico } from "@/server/avisos-acoes";
import { useFormulario } from "@/lib/use-formulario";
import { LIMITES_AVISO_AUTOMATICO, ROTULO_AVISO_AUTOMATICO, type ItemAvisoAutomatico } from "@/lib/avisos-automaticos";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

function FaixaPrazo({ faixa }: { faixa: { texto: string; vencido: boolean } }) {
  const Icone = faixa.vencido ? AlertTriangle : Clock;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
        faixa.vencido ? "border-danger/30 bg-danger/5 text-danger" : "border-line bg-surface text-ink-secondary"
      }`}
    >
      <Icone size={12} aria-hidden="true" />
      {faixa.texto}
    </span>
  );
}

/**
 * Aviso automático da Avaliação ou do Feedback: fixado no topo do quadro, sempre aberto, com o botão
 * que leva direto ao formulário. Some quando a pessoa termina. A coordenação vê o andamento e edita
 * o título, o texto e o botão.
 */
export function AvisoAutomatico({ item }: { item: ItemAvisoAutomatico }) {
  const [editando, setEditando] = useState(false);
  const gestao = item.gestao;
  const semRodada = gestao !== undefined && gestao.rodadas.length === 0;
  const tituloId = `aviso-automatico-${item.tipo}`;
  // Quem só acompanha (a coordenação no Feedback) vê o prazo da rodada, sem botão.
  const prazosDaGestao = item.pessoais.length === 0 ? (gestao?.rodadas ?? []) : [];

  return (
    <li>
      <article
        aria-labelledby={tituloId}
        className={`relative overflow-hidden rounded-2xl border py-4 pl-5 pr-4 shadow-card ${
          semRodada ? "border-line bg-surface" : "border-petrol/35 bg-gradient-to-b from-active/60 to-surface"
        }`}
      >
        <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${semRodada ? "bg-line" : "bg-gold"}`} />
        <div className="flex items-start gap-2">
          <Pin size={14} className="mt-1 shrink-0 text-petrol-text" aria-label="Fixado" />
          <h3 id={tituloId} className="min-w-0 text-[15px] font-semibold leading-snug text-navy">
            {item.titulo}
          </h3>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {gestao && <span className="rounded-full bg-navy px-2 py-0.5 font-semibold text-white">Automático</span>}
          <span className="rounded-full bg-gold/15 px-2 py-0.5 font-semibold text-navy">{ROTULO_AVISO_AUTOMATICO[item.tipo]}</span>
          {[...item.pessoais, ...prazosDaGestao].slice(0, 1).map((r) => (
            <span key={r.rodadaId} className="text-ink-muted">
              {r.rotulo}
            </span>
          ))}
        </div>
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">{item.texto}</p>

        {item.pessoais.map((r) => (
          <div key={r.rodadaId} className="mt-3">
            {item.pessoais.length > 1 && <p className="mb-1 text-xs font-medium text-ink-secondary">{r.rotulo}</p>}
            <FaixaPrazo faixa={r.faixa} />
            <Link
              href={r.link}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy/90"
            >
              {item.botao}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        ))}
        {prazosDaGestao.map((r) => (
          <div key={r.rodadaId} className="mt-3">
            {prazosDaGestao.length > 1 && <p className="mb-1 text-xs font-medium text-ink-secondary">{r.rotulo}</p>}
            <FaixaPrazo faixa={r.faixa} />
          </div>
        ))}

        {gestao && (
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-line bg-bg/70 px-4 py-3 text-sm">
            {semRodada ? (
              <p className="text-xs text-ink-secondary">
                Nenhum {item.tipo === "EVALUATION" ? "quadrimestre" : "semestre"} com {ROTULO_AVISO_AUTOMATICO[item.tipo]} aberto: ninguém vê este aviso agora.
              </p>
            ) : (
              gestao.rodadas.map((r) => (
                <div key={r.rodadaId}>
                  <p className="font-medium text-navy">
                    {gestao.rodadas.length > 1 && <span className="font-normal text-ink-secondary">{r.rotulo}: </span>}
                    {r.andamento}
                  </p>
                  {r.faltam.length > 0 && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs font-medium text-petrol-text">
                        {item.tipo === "EVALUATION" ? "Quem ainda não terminou" : "Quem ainda não respondeu"} ({r.faltam.length})
                      </summary>
                      <ul className="mt-2 list-disc pl-5 text-xs text-ink-secondary">
                        {r.faltam.map((n) => (
                          <li key={n}>{n}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <Link href={r.link} className="mt-1 inline-block text-xs font-medium text-petrol-text underline-offset-2 hover:underline">
                    Ver andamento
                  </Link>
                </div>
              ))
            )}
            <p className="text-xs text-ink-secondary">
              Aparece só para {gestao.publico}. Some para cada um ao terminar e para todos quando o {item.tipo === "EVALUATION" ? "quadrimestre" : "semestre"} for finalizado.
            </p>
            <div>
              <button
                type="button"
                onClick={() => setEditando((v) => !v)}
                aria-expanded={editando}
                className="rounded-lg border border-navy px-3 py-1.5 text-xs font-medium text-navy hover:bg-surface"
              >
                {editando ? "Fechar edição" : "Editar"}
                <span className="sr-only"> aviso automático da {ROTULO_AVISO_AUTOMATICO[item.tipo]}</span>
              </button>
            </div>
            {editando && (
              <div className="rounded-xl border border-line bg-surface p-4">
                <FormularioAvisoAutomatico item={item} aoSalvar={() => setEditando(false)} />
              </div>
            )}
          </div>
        )}
      </article>
    </li>
  );
}

function FormularioAvisoAutomatico({ item, aoSalvar }: { item: ItemAvisoAutomatico; aoSalvar: () => void }) {
  const [estado, aoEnviar, pendente] = useFormulario(async (anterior, dados) => {
    const r = await salvarAvisoAutomatico(item.tipo, anterior, dados);
    if (r.ok) aoSalvar();
    return r;
  });
  const s = item.tipo.toLowerCase();
  const L = LIMITES_AVISO_AUTOMATICO;

  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-4">
      <Campo rotulo="Título" id={`auto-titulo-${s}`} name="titulo" defaultValue={item.titulo} maxLength={L.titulo.max} required />
      <div>
        <label htmlFor={`auto-texto-${s}`} className="block text-sm font-medium text-navy">
          Texto
        </label>
        <textarea
          id={`auto-texto-${s}`}
          name="texto"
          rows={4}
          maxLength={L.texto.max}
          defaultValue={item.texto}
          required
          className="mt-1.5 block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink"
        />
      </div>
      <Campo rotulo="Texto do botão" id={`auto-botao-${s}`} name="botao" defaultValue={item.botao} maxLength={L.botao.max} required />
      <p className="rounded-xl bg-bg px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
        <span className="font-semibold text-navy">Automático, não editável:</span> o público, o prazo, o link do formulário e o aviso
        fixado no topo. Este aviso não pode ser excluído.
      </p>
      <Erro mensagem={estado.erro} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Salvar"}</BotaoPrimario>
    </form>
  );
}
