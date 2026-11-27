"use client";

import { useState } from "react";
import { Plus, Upload } from "lucide-react";
import { Janela } from "@/components/ui/janela";
import { EnvioDocumento } from "./documentos";

/**
 * Envio de documento para a pasta aberta da Biblioteca. `botao` é o botão do cabeçalho; `area` é a faixa
 * no fim da pasta, que também aceita arquivo arrastado (o formulário abre já com ele escolhido).
 */
export function EnvioNaPasta({ pastaId, nomePasta, variante }: { pastaId: string; nomePasta: string; variante: "botao" | "area" }) {
  const [aberta, setAberta] = useState(false);
  const [arquivo, setArquivo] = useState<File | undefined>();
  const [sobre, setSobre] = useState(false);

  function abrir(f?: File) {
    setArquivo(f);
    setAberta(true);
  }

  return (
    <>
      {variante === "botao" ? (
        <button
          type="button"
          onClick={() => abrir()}
          aria-label="Enviar documento para esta pasta"
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-semibold text-white shadow-card hover:bg-navy/90"
        >
          <Plus size={16} aria-hidden="true" />
          Enviar documento
        </button>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setSobre(true);
          }}
          onDragLeave={() => setSobre(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSobre(false);
            const f = e.dataTransfer.files?.[0];
            if (f) abrir(f);
          }}
          className={`m-5 flex flex-wrap items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed px-4 py-4 text-center text-[13px] ${
            sobre ? "border-petrol bg-active text-petrol-text" : "border-ink-muted/40 bg-bg/60 text-ink-secondary"
          }`}
        >
          <Upload size={16} aria-hidden="true" />
          <span>
            Arraste um arquivo para cá ou{" "}
            <button type="button" onClick={() => abrir()} className="font-semibold text-petrol-text underline-offset-2 hover:underline">
              escolha no computador
            </button>{" "}
            para enviar em “{nomePasta}”.
          </span>
        </div>
      )}
      <Janela aberta={aberta} aoFechar={() => setAberta(false)} titulo={`Enviar para “${nomePasta}”`} lateral>
        <EnvioDocumento pastaId={pastaId} rotuloBotao="Enviar" arquivoInicial={arquivo} aoEnviar={() => setAberta(false)} />
      </Janela>
    </>
  );
}
