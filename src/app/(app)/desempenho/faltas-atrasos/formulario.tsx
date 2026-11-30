"use client";

import { useState } from "react";
import { Clock, Info, UserX } from "lucide-react";
import { useFormulario } from "@/lib/use-formulario";
import { editarFaltaOuAtraso, registrarFaltaOuAtraso } from "@/server/faltas-acoes";
import {
  calcularAtraso,
  formatarDuracao,
  horaParaMinutos,
  HORARIOS_PREVISTOS,
  LIMITES_REGISTRO,
  type TipoRegistro,
} from "@/lib/desempenho/faltas";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

const CLASSE =
  "mt-1.5 block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted";

/** Máscara de digitação de horário: só números, com os dois-pontos (hh:mm, 24 horas). */
function mascararHora(digitado: string): string {
  const n = digitado.replace(/\D/g, "").slice(0, 4);
  return n.length <= 2 ? n : `${n.slice(0, 2)}:${n.slice(2)}`;
}

/**
 * Horário sempre em hh:mm (24 horas), qualquer que seja o idioma do navegador (o campo de horário
 * nativo mostra AM/PM em navegadores em inglês), como o campo de data do sistema.
 */
function CampoHora({ id, valor, aoMudar, descritoPor }: { id: string; valor: string; aoMudar: (v: string) => void; descritoPor?: string }) {
  const valido = valor === "" || horaParaMinutos(valor) !== null;
  return (
    <input
      id={id}
      name={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="hh:mm"
      maxLength={5}
      required
      value={valor}
      onChange={(e) => aoMudar(mascararHora(e.target.value))}
      aria-invalid={!valido || undefined}
      aria-describedby={descritoPor}
      pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
      title="Horário no formato hh:mm (24 horas)"
      className={`${CLASSE} max-w-32 tabular-nums`}
    />
  );
}

export type ValoresRegistro = {
  residenteId: string;
  tipo: TipoRegistro;
  data: string;
  previsto: string;
  chegada: string;
  comentario: string;
  justificada: "sim" | "nao" | "";
};

/**
 * Registrar ou editar uma falta ou um atraso. `pedirJustificativa`: a coordenação escolhe entre
 * justificada e injustificada (no registro do preceptor isso fica para a apreciação).
 * `pedirMotivo`: edição de um registro já aceito (o motivo vai para a auditoria).
 */
export function FormularioRegistro({
  residentes,
  inicial,
  idEdicao,
  pedirJustificativa,
  pedirMotivo = false,
}: {
  residentes: { id: string; nome: string; ano: string }[];
  inicial?: ValoresRegistro;
  idEdicao?: string;
  pedirJustificativa: boolean;
  pedirMotivo?: boolean;
}) {
  const acao = idEdicao ? editarFaltaOuAtraso.bind(null, idEdicao) : registrarFaltaOuAtraso;
  const [estado, enviar, pendente] = useFormulario(acao, {});
  const [tipo, setTipo] = useState<TipoRegistro>(inicial?.tipo ?? "ABSENCE");
  const [previsto, setPrevisto] = useState(inicial?.previsto ?? "");
  const [chegada, setChegada] = useState(inicial?.chegada ?? "");
  const [comentario, setComentario] = useState(inicial?.comentario ?? "");

  const p = horaParaMinutos(previsto);
  const c = horaParaMinutos(chegada);
  const calculo = p !== null && c !== null ? calcularAtraso(p, c) : null;
  const anos = [...new Set(residentes.map((r) => r.ano))];

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-6 shadow-card">
      <div>
        <label htmlFor="residente" className="block text-sm font-medium text-navy">
          Residente
        </label>
        <select id="residente" name="residente" required defaultValue={inicial?.residenteId ?? ""} className={CLASSE}>
          <option value="" disabled>
            Escolha o residente
          </option>
          {anos.map((ano) => (
            <optgroup key={ano} label={ano}>
              {residentes
                .filter((r) => r.ano === ano)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nome}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-navy">O que aconteceu</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {(
            [
              { valor: "ABSENCE", rotulo: "Falta", ajuda: "Não compareceu", Icone: UserX },
              { valor: "LATENESS", rotulo: "Atraso", ajuda: "Chegou depois do horário", Icone: Clock },
            ] as const
          ).map((o) => (
            <label
              key={o.valor}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 has-[:checked]:border-navy has-[:checked]:bg-active has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-petrol"
            >
              <input
                type="radio"
                name="tipo"
                value={o.valor}
                checked={tipo === o.valor}
                onChange={() => setTipo(o.valor)}
                className="sr-only"
              />
              <o.Icone size={20} strokeWidth={1.6} className="shrink-0 text-navy" aria-hidden="true" />
              <span>
                <span className="block text-sm font-semibold text-navy">{o.rotulo}</span>
                <span className="block text-xs text-ink-secondary">{o.ajuda}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <Campo rotulo="Data" id="data" type="date" required defaultValue={inicial?.data} />

      {tipo === "LATENESS" && (
        <fieldset className="rounded-xl border border-line bg-bg/50 p-4">
          <legend className="px-1 text-sm font-medium text-navy">Horários</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="previsto" className="block text-sm font-medium text-navy">
                Horário previsto
              </label>
              <CampoHora id="previsto" valor={previsto} aoMudar={setPrevisto} descritoPor="previsto-atalhos" />
              <div id="previsto-atalhos" className="mt-2 flex flex-wrap gap-1.5">
                {HORARIOS_PREVISTOS.map((h) => (
                  <button
                    key={h.hora}
                    type="button"
                    onClick={() => setPrevisto(h.hora)}
                    aria-pressed={previsto === h.hora}
                    className="min-h-8 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink-secondary hover:border-navy hover:text-navy aria-pressed:border-navy aria-pressed:bg-navy aria-pressed:text-white"
                  >
                    {h.rotulo}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="chegada" className="block text-sm font-medium text-navy">
                Horário em que chegou
              </label>
              <CampoHora id="chegada" valor={chegada} aoMudar={setChegada} />
            </div>
          </div>
          <p role="status" className="mt-3 text-sm">
            {calculo === null ? (
              <span className="text-ink-muted">O atraso é calculado a partir dos dois horários.</span>
            ) : typeof calculo === "number" ? (
              <span className="font-semibold text-warning">Atraso de {formatarDuracao(calculo)}</span>
            ) : (
              <span className="text-danger">{calculo.erro}</span>
            )}
          </p>
        </fieldset>
      )}

      <div>
        <label htmlFor="comentario" className="block text-sm font-medium text-navy">
          Comentário <span className="font-normal text-ink-muted">(opcional)</span>
        </label>
        <textarea
          id="comentario"
          name="comentario"
          rows={3}
          maxLength={LIMITES_REGISTRO.comentario}
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
          aria-describedby="comentario-contador"
          className={CLASSE}
        />
        <p id="comentario-contador" className="mt-1 text-right text-xs text-ink-muted">
          {comentario.length} de {LIMITES_REGISTRO.comentario} caracteres
        </p>
      </div>

      {pedirJustificativa ? (
        <fieldset>
          <legend className="text-sm font-medium text-navy">Justificativa</legend>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
            {(
              [
                { valor: "nao", rotulo: tipo === "ABSENCE" ? "Injustificada" : "Injustificado", ajuda: "Entra na contagem do quadro" },
                { valor: "sim", rotulo: tipo === "ABSENCE" ? "Justificada" : "Justificado", ajuda: "Fica só como registro" },
              ] as const
            ).map((o) => (
              <label
                key={o.valor}
                className="flex flex-1 cursor-pointer items-start gap-2.5 rounded-xl border border-line px-4 py-3 has-[:checked]:border-navy has-[:checked]:bg-active"
              >
                <input type="radio" name="justificada" value={o.valor} required defaultChecked={inicial?.justificada === o.valor} className="mt-0.5" />
                <span>
                  <span className="block text-sm font-semibold text-navy">{o.rotulo}</span>
                  <span className="block text-xs text-ink-secondary">{o.ajuda}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="flex items-start gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-ink-secondary">
          <Info size={14} className="mt-0.5 shrink-0 text-petrol" aria-hidden="true" />
          O registro vai para a apreciação da coordenação, que decide se é justificado. Você pode editá-lo ou
          cancelá-lo até lá. O residente não vê este registro.
        </p>
      )}

      {pedirMotivo && (
        <div>
          <label htmlFor="motivo" className="block text-sm font-medium text-navy">
            Motivo da alteração
          </label>
          <textarea id="motivo" name="motivo" rows={2} required maxLength={LIMITES_REGISTRO.motivo.max} className={CLASSE} />
          <p className="mt-1 text-xs text-ink-muted">Fica registrado na auditoria.</p>
        </div>
      )}

      <div aria-live="polite">
        <Erro mensagem={estado.erro} />
      </div>
      <div className="max-w-xs">
        <BotaoPrimario pendente={pendente}>
          {pendente ? "Salvando..." : idEdicao ? "Salvar alterações" : pedirJustificativa ? "Registrar" : "Enviar à coordenação"}
        </BotaoPrimario>
      </div>
    </form>
  );
}
