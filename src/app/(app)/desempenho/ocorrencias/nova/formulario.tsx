"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import { useFormulario } from "@/lib/use-formulario";
import { enviarOcorrencia } from "@/server/ocorrencias-acoes";
import { LIMITES_OCORRENCIA } from "@/lib/ocorrencias/regras";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

const CLASSE =
  "mt-1.5 block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted";

export function FormularioOcorrencia({ pessoas }: { pessoas: { id: string; rotulo: string; grupo: string }[] }) {
  const [estado, enviar, pendente] = useFormulario(enviarOcorrencia, {});
  const [relato, setRelato] = useState("");
  const grupos = [...new Set(pessoas.map((p) => p.grupo))];

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6 shadow-card">
      <p className="flex items-start gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-ink-secondary">
        <Lock size={14} className="mt-0.5 shrink-0 text-petrol" aria-hidden="true" />
        Sigiloso: só você e a coordenação veem esta ocorrência. A pessoa envolvida não é informada.
      </p>

      <div>
        <label htmlFor="envolvido" className="block text-sm font-medium text-navy">
          Pessoa envolvida (opcional)
        </label>
        <select id="envolvido" name="envolvido" defaultValue="" aria-describedby="envolvido-ajuda" className={CLASSE}>
          <option value="">Nenhuma pessoa (só o relato)</option>
          {grupos.map((g) => (
            <optgroup key={g} label={g}>
              {pessoas
                .filter((p) => p.grupo === g)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.rotulo}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <p id="envolvido-ajuda" className="mt-1 text-xs text-ink-muted">Deixe em branco se o relato não for sobre uma pessoa.</p>
      </div>

      <div>
        <label htmlFor="outras" className="block text-sm font-medium text-navy">
          Outras pessoas relacionadas (opcional)
        </label>
        <input id="outras" name="outras" maxLength={LIMITES_OCORRENCIA.outras} className={CLASSE} />
        <p className="mt-1 text-xs text-ink-muted">Texto livre: pessoas cadastradas ou não (ex.: técnico de enfermagem do plantão).</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Data do ocorrido" id="data" type="date" required />
        <div>
          <label htmlFor="local" className="block text-sm font-medium text-navy">
            Local
          </label>
          <input id="local" name="local" required maxLength={LIMITES_OCORRENCIA.local.max} className={CLASSE} />
        </div>
      </div>

      <div>
        <label htmlFor="relato" className="block text-sm font-medium text-navy">
          Relato breve do ocorrido
        </label>
        <textarea
          id="relato"
          name="relato"
          rows={6}
          required
          maxLength={LIMITES_OCORRENCIA.relato.max}
          value={relato}
          onChange={(e) => setRelato(e.target.value)}
          aria-describedby="relato-contador"
          className={CLASSE}
        />
        <p id="relato-contador" className="mt-1 text-right text-xs text-ink-muted">
          {relato.length} de {LIMITES_OCORRENCIA.relato.max} caracteres
        </p>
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
          Até 3 arquivos PDF, PNG ou JPG, com até 10 MB cada. Não inclua dados de pacientes.
        </p>
      </div>

      <div className="rounded-xl border border-line bg-bg px-3.5 py-3">
        <label className="flex items-start gap-2.5 text-sm font-medium text-navy">
          <input type="checkbox" name="anonima" value="1" aria-describedby="anonima-ajuda" className="mt-0.5 h-4 w-4 shrink-0 accent-petrol" />
          Enviar de forma anônima
        </label>
        <p id="anonima-ajuda" className="mt-1 pl-6.5 text-xs text-ink-secondary">
          A coordenação não vê o seu nome. Você continua acompanhando a ocorrência e recebe a resposta. Só em situação
          excepcional a coordenação pode identificar quem enviou, com justificativa registrada na auditoria.
        </p>
      </div>

      <div aria-live="polite">
        <Erro mensagem={estado.erro} />
      </div>
      <div className="max-w-xs">
        <BotaoPrimario pendente={pendente}>{pendente ? "Enviando..." : "Enviar à coordenação"}</BotaoPrimario>
      </div>
    </form>
  );
}
