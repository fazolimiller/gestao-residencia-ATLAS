"use client";

import { useState } from "react";
import { Pin } from "lucide-react";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { alternarFixado, excluirAviso, marcarAvisoLido } from "@/server/avisos-acoes";
import { FormularioAviso, type ValoresAviso } from "./formulario-aviso";

export type ItemAviso = {
  id: string;
  titulo: string;
  texto: string;
  categoria: string;
  publicoRotulo: string;
  publicadoEm: string;
  autor: string;
  dataEvento: string | null;
  fixado: boolean;
  expirado: boolean;
  expiraEm: string | null;
  lido: boolean;
  /** Só para a coordenação. */
  gestao?: { lidos: number; total: number; faltam: string[]; valores: ValoresAviso };
};

const COR_CATEGORIA: Record<string, string> = {
  Prova: "bg-warning/10 text-warning",
  Obrigação: "bg-danger/10 text-danger",
  Evento: "bg-active text-petrol-text",
  Geral: "bg-bg text-ink-secondary",
};

/** Um aviso na lista. Abrir marca como lido; a coordenação vê quem leu e pode editar. */
export function AvisoItem({ item }: { item: ItemAviso }) {
  const [lido, setLido] = useState(item.lido);
  const [editando, setEditando] = useState(false);

  function aoAbrir(e: React.SyntheticEvent<HTMLDetailsElement>) {
    if (e.currentTarget.open && !lido) {
      setLido(true);
      void marcarAvisoLido(item.id);
    }
  }

  return (
    <li>
      <details onToggle={aoAbrir} className="group rounded-lg border border-line bg-surface">
        <summary
          className={`flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 ${lido ? "" : "bg-active/50"}`}
        >
          {!lido && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-petrol" role="img" aria-label="Não lido" />}
          {item.fixado && <Pin size={14} className="shrink-0 text-petrol-text" aria-label="Fixado" />}
          <span className={`min-w-0 flex-1 text-sm text-navy ${lido ? "font-medium" : "font-semibold"}`}>{item.titulo}</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COR_CATEGORIA[item.categoria] ?? COR_CATEGORIA.Geral}`}>
            {item.categoria}
          </span>
          {item.dataEvento && <span className="text-xs font-medium text-ink-secondary">Data: {item.dataEvento}</span>}
          <span className="text-xs text-ink-muted">{item.publicadoEm}</span>
        </summary>

        <div className="border-t border-line px-4 py-4">
          <p className="whitespace-pre-line text-sm text-ink">{item.texto}</p>
          <p className="mt-3 text-xs text-ink-muted">
            Publicado por {item.autor} · Para: {item.publicoRotulo}
            {item.expiraEm && ` · ${item.expirado ? "Expirou" : "Expira"} em ${item.expiraEm}`}
          </p>

          {item.gestao && (
            <div className="mt-4 flex flex-col gap-3 rounded-md border border-line bg-bg px-4 py-3 text-sm">
              <p className="font-medium text-navy">
                {item.gestao.lidos} de {item.gestao.total} leram
                {item.expirado && <span className="ml-2 text-xs font-normal text-danger">(aviso expirado)</span>}
              </p>
              {item.gestao.faltam.length > 0 && (
                <details>
                  <summary className="cursor-pointer text-xs font-medium text-petrol-text">
                    Quem ainda não leu ({item.gestao.faltam.length})
                  </summary>
                  <ul className="mt-2 list-disc pl-5 text-xs text-ink-secondary">
                    {item.gestao.faltam.map((n) => <li key={n}>{n}</li>)}
                  </ul>
                </details>
              )}
              <div className="flex flex-wrap gap-2">
                <BotaoAcao
                  acao={alternarFixado.bind(null, item.id)}
                  rotulo={item.fixado ? "Desafixar" : "Fixar no topo"}
                  variante="discreto"
                />
                <button
                  type="button"
                  onClick={() => setEditando((v) => !v)}
                  aria-expanded={editando}
                  className="rounded-md border border-navy px-3 py-1.5 text-xs font-medium text-navy hover:bg-surface"
                >
                  {editando ? "Fechar edição" : "Editar"}
                </button>
                <BotaoAcao
                  acao={excluirAviso.bind(null, item.id)}
                  rotulo="Excluir"
                  variante="discreto"
                  perigo
                  tituloConfirmacao="Excluir aviso?"
                  confirmacao="O aviso e o registro de quem o leu serão apagados. Essa ação não pode ser desfeita."
                />
              </div>
              {editando && (
                <div className="rounded-md border border-line bg-surface p-4">
                  <FormularioAviso inicial={item.gestao.valores} aoSalvar={() => setEditando(false)} />
                </div>
              )}
            </div>
          )}
        </div>
      </details>
    </li>
  );
}
