"use client";

import { useState, useTransition } from "react";
import { Plus, TriangleAlert, X } from "lucide-react";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import type { AnoResidencia } from "@/lib/escala/regras/tipos";
import { adicionarFolga, escalarNaCelula, removerAtribuicao, removerDiaria, removerFolga } from "@/server/escala-acoes";

export type ItemCelula = {
  id: string;
  tipo: "diaria" | "plantao" | "folga";
  nome: string;
  rascunho: boolean;
  alerta: boolean;
  /** Texto pequeno ao lado do nome (ex.: "planejada", "até 23/12"). */
  detalhe?: string;
  /** Ano do residente (R1, R2, R3), para a etiqueta colorida. */
  ano?: AnoResidencia;
};

type Residente = { id: string; nome: string; ano: string };

/** "Ana Ribeiro" vira "Ana R."; nomes de uma palavra ficam como estão. */
function nomeCurto(nome: string) {
  const partes = nome.trim().split(/\s+/);
  if (partes.length < 2) return nome;
  const ultimo = partes[partes.length - 1];
  // Nomes fictícios do tipo "Residente R1 3" viram "Residente 3" (o ano já está na etiqueta).
  if (/^\d+$/.test(ultimo)) return `${partes[0]} ${ultimo}`;
  return `${partes[0]} ${ultimo[0]}.`;
}

/**
 * Uma célula da tabela "Escala do mês": lista quem está escalado em etiquetas com o ano e, para a
 * coordenação, permite remover e adicionar residentes (quantos forem necessários). Quando a célula
 * tem uma cobertura mínima, mostra "n/mín" no canto e destaca o botão de adicionar se faltar gente.
 */
export function CelulaEscala({
  coluna,
  rotuloColuna,
  data,
  itens,
  residentes,
  editavel,
  cobertura = 0,
}: {
  coluna: string;
  rotuloColuna: string;
  data: string;
  itens: ItemCelula[];
  residentes: Residente[];
  editavel: boolean;
  /** Quantos residentes a célula precisa (0 = sem mínimo). */
  cobertura?: number;
}) {
  const [adicionando, setAdicionando] = useState(false);
  const [escolhido, setEscolhido] = useState("");
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const dataBr = `${data.slice(8)}/${data.slice(5, 7)}`;

  function remover(item: ItemCelula) {
    iniciar(async () => {
      const r =
        item.tipo === "diaria"
          ? await removerDiaria(item.id)
          : item.tipo === "folga"
            ? await removerFolga(item.id)
            : await removerAtribuicao(item.id);
      setMensagem(r.erro ?? null);
    });
  }

  function adicionar() {
    iniciar(async () => {
      const r = coluna === "FOLGA" ? await adicionarFolga(data, escolhido) : await escalarNaCelula(coluna, data, escolhido);
      // Mostra o erro, ou o aviso de folga planejada que não foi criada (caiu em férias).
      setMensagem(r.erro ?? (r.ok?.includes("folga") ? r.ok : null));
      if (!r.erro) {
        setEscolhido("");
        setAdicionando(false);
      }
    });
  }

  const jaEscalados = new Set(itens.map((i) => i.nome));

  const faltando = cobertura > 0 && itens.length < cobertura;

  return (
    <div className={`flex flex-col gap-1.5 ${cobertura > 0 ? "pr-9" : ""}`}>
      {cobertura > 0 && (
        <span
          className={`absolute right-2 top-2 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
            faltando ? "bg-warning/10 text-warning" : "bg-success/10 text-success"
          }`}
          title={faltando ? `Mínimo de ${cobertura} residente(s) neste dia` : "Cobertura completa"}
        >
          {itens.length}/{cobertura}
          <span className="sr-only">{faltando ? " (falta residente)" : " (completo)"}</span>
        </span>
      )}
      {itens.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {itens.map((item) => (
            <li
              key={item.id}
              className={`group/item inline-flex max-w-full items-center gap-1.5 rounded-md border py-0.5 pl-1 pr-1.5 text-xs font-medium ${
                item.rascunho ? "border-dashed border-ink-muted/50 bg-bg text-ink-secondary" : "border-line bg-surface text-ink"
              } ${item.alerta ? "border-warning/60" : ""}`}
              title={`${item.nome}${item.rascunho ? " (rascunho)" : ""}${item.detalhe ? ` · ${item.detalhe}` : ""}`}
            >
              {item.ano && <EtiquetaAno ano={item.ano} />}
              {item.alerta && <TriangleAlert size={12} className="shrink-0 text-warning" aria-label="Com alerta" />}
              <span className="truncate">{nomeCurto(item.nome)}</span>
              {item.rascunho && <span className="sr-only">(rascunho)</span>}
              {item.detalhe && <span className="shrink-0 text-[10px] font-normal text-ink-muted">{item.detalhe}</span>}
              {editavel && (
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() => remover(item)}
                  aria-label={`Remover ${item.nome} de ${rotuloColuna} em ${dataBr}`}
                  className="-mr-0.5 shrink-0 rounded p-0.5 text-ink-muted opacity-60 hover:bg-danger/10 hover:text-danger hover:opacity-100 focus-visible:opacity-100 disabled:opacity-50"
                >
                  <X size={12} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {editavel &&
        (adicionando ? (
          <div className="flex items-center gap-1">
            <select
              aria-label={`Escolher residente para ${rotuloColuna} em ${dataBr}`}
              value={escolhido}
              onChange={(e) => setEscolhido(e.target.value)}
              className="w-full min-w-0 rounded-lg border border-line bg-surface px-1 py-1 text-xs"
            >
              <option value="">Escolha...</option>
              {residentes
                .filter((r) => !jaEscalados.has(r.nome))
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nome} ({r.ano})
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={pendente || !escolhido}
              onClick={adicionar}
              aria-label={`Confirmar residente em ${rotuloColuna} em ${dataBr}`}
              className="rounded-lg bg-navy px-2 py-1 text-xs font-medium text-white hover:bg-navy/90 disabled:opacity-50"
            >
              {pendente ? "..." : "OK"}
            </button>
            <button
              type="button"
              onClick={() => {
                setAdicionando(false);
                setEscolhido("");
              }}
              aria-label="Cancelar"
              className="rounded p-0.5 text-ink-muted hover:bg-bg"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setAdicionando(true);
              setMensagem(null);
            }}
            aria-label={`Adicionar residente em ${rotuloColuna} em ${dataBr}`}
            title={itens.length === 0 ? "Adicionar residente" : "Adicionar mais um"}
            className={`flex w-fit items-center gap-0.5 rounded-md border border-dashed px-1.5 py-0.5 text-[11px] font-medium ${
              faltando
                ? "border-warning/50 bg-warning/5 text-warning hover:bg-warning/10"
                : "border-line text-ink-muted hover:border-petrol hover:text-petrol-text"
            }`}
          >
            <Plus size={12} aria-hidden="true" />
            {faltando ? "Adicionar" : ""}
          </button>
        ))}

      {mensagem && (
        <p role="alert" className="text-[11px] text-danger">
          {mensagem}
        </p>
      )}
    </div>
  );
}
