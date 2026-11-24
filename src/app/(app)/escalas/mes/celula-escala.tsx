"use client";

import { useState, useTransition } from "react";
import { Plus, TriangleAlert, X } from "lucide-react";
import { adicionarFolga, escalarNaCelula, removerAtribuicao, removerDiaria, removerFolga } from "@/server/escala-acoes";

export type ItemCelula = {
  id: string;
  tipo: "diaria" | "plantao" | "folga";
  nome: string;
  rascunho: boolean;
  alerta: boolean;
  /** Texto pequeno ao lado do nome (ex.: "planejada", "até 23/12"). */
  detalhe?: string;
};

type Residente = { id: string; nome: string; ano: string };

/**
 * Uma célula da tabela "Escala do mês": lista quem está escalado e, para a coordenação,
 * permite remover e adicionar residentes (quantos forem necessários).
 */
export function CelulaEscala({
  coluna,
  rotuloColuna,
  data,
  itens,
  residentes,
  editavel,
}: {
  coluna: string;
  rotuloColuna: string;
  data: string;
  itens: ItemCelula[];
  residentes: Residente[];
  editavel: boolean;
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

  return (
    <div className="flex flex-col gap-1">
      <ul className="flex flex-col gap-1">
        {itens.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-1">
            <span className={`flex min-w-0 items-center gap-1 ${item.rascunho ? "italic text-ink-secondary" : ""}`}>
              {item.alerta && <TriangleAlert size={12} className="shrink-0 text-warning" aria-label="Com alerta" />}
              <span className="truncate" title={item.rascunho ? `${item.nome} (rascunho)` : item.nome}>
                {item.nome}
              </span>
              {item.detalhe && <span className="shrink-0 text-[10px] text-ink-muted">{item.detalhe}</span>}
            </span>
            {editavel && (
              <button
                type="button"
                disabled={pendente}
                onClick={() => remover(item)}
                aria-label={`Remover ${item.nome} de ${rotuloColuna} em ${dataBr}`}
                className="shrink-0 rounded p-0.5 text-ink-muted hover:bg-danger/10 hover:text-danger disabled:opacity-50"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>

      {editavel &&
        (adicionando ? (
          <div className="flex items-center gap-1">
            <select
              aria-label={`Escolher residente para ${rotuloColuna} em ${dataBr}`}
              value={escolhido}
              onChange={(e) => setEscolhido(e.target.value)}
              className="w-full min-w-0 rounded-md border border-line bg-surface px-1 py-1 text-xs"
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
              className="rounded-md bg-navy px-2 py-1 text-xs font-medium text-white hover:bg-navy/90 disabled:opacity-50"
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
            className="flex w-fit items-center gap-0.5 rounded-md border border-dashed border-line px-1.5 py-0.5 text-[11px] text-ink-muted hover:border-petrol hover:text-petrol-text"
          >
            <Plus size={12} aria-hidden="true" />
            {itens.length === 0 ? "Adicionar" : "Mais um"}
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
