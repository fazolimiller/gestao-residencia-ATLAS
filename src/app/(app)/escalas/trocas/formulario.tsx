"use client";

import { useState } from "react";
import { useFormulario } from "@/lib/use-formulario";
import { pedirTroca } from "@/server/trocas-acoes";
import { LIMITES_TROCA } from "@/lib/trocas/regras";
import { BotaoPrimario, Erro } from "@/components/ui/campos";

const CLASSE =
  "mt-1.5 block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted";

/** Novo pedido de troca: texto livre e anexos opcionais. */
export function FormularioTroca() {
  const [estado, enviar, pendente] = useFormulario(pedirTroca, {});
  const [texto, setTexto] = useState("");
  // Depois de enviado, limpa o formulário (nova `key`) para o próximo pedido.
  const [anterior, setAnterior] = useState(estado);
  const [versao, setVersao] = useState(0);
  if (estado !== anterior) {
    setAnterior(estado);
    if (estado.ok) {
      setTexto("");
      setVersao((v) => v + 1);
    }
  }

  return (
    <form key={versao} onSubmit={enviar} className="flex flex-col gap-4">
      <div>
        <label htmlFor="texto" className="block text-sm font-medium text-navy">
          O que você quer trocar?
        </label>
        <textarea
          id="texto"
          name="texto"
          rows={6}
          required
          maxLength={LIMITES_TROCA.texto.max}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-describedby="texto-ajuda texto-contador"
          placeholder="Ex.: trocar o meu noturno de 12/12 com o da colega no dia 19/12, que já concordou."
          className={CLASSE}
        />
        <div className="mt-1 flex justify-between gap-3 text-xs text-ink-muted">
          <p id="texto-ajuda">Escreva com as datas e as pessoas envolvidas.</p>
          <p id="texto-contador" className="shrink-0">
            {texto.length} de {LIMITES_TROCA.texto.max}
          </p>
        </div>
      </div>

      <div>
        <label htmlFor="anexos" className="block text-sm font-medium text-navy">
          Anexos (opcional)
        </label>
        <input
          id="anexos"
          name="anexos"
          type="file"
          multiple
          accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
          aria-describedby="anexos-ajuda"
          className="mt-1.5 block w-full text-sm text-ink-secondary file:mr-3 file:rounded-lg file:border file:border-line file:bg-bg file:px-3 file:py-1.5 file:text-sm file:text-navy"
        />
        <p id="anexos-ajuda" className="mt-1 text-xs text-ink-muted">
          Até {LIMITES_TROCA.anexos} arquivos PDF, PNG ou JPG, com até 10 MB cada. Não inclua dados de pacientes.
        </p>
      </div>

      <div aria-live="polite">
        <Erro mensagem={estado.erro} />
        {estado.ok && (
          <p role="status" className="text-sm text-success">
            {estado.ok}
          </p>
        )}
      </div>
      <div className="max-w-xs">
        <BotaoPrimario pendente={pendente}>{pendente ? "Enviando..." : "Enviar pedido"}</BotaoPrimario>
      </div>
    </form>
  );
}
