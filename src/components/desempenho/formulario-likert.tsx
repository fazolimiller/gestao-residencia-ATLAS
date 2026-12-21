import { Info } from "lucide-react";
import {
  AVISOS_FIXOS,
  AVISO_COMENTARIO,
  ESCALA_DO_TIPO,
  LIMITES,
  ROTULO_NA,
  VALOR_NA,
  aceitaNaoObservei,
  gruposPorSecao,
  partesDaDescricao,
  type ConteudoFormulario,
  type TipoFormulario,
} from "@/lib/desempenho/formularios";

/** Resposta já dada a uma pergunta (nota nula = N/A, ou texto da pergunta aberta). */
export type RespostaAnterior = { nota: number | null; texto: string | null };

/**
 * Formulário como quem responde o vê: perguntas de nota (Avaliação: 1 a 10, de Muito insatisfatório a
 * Excelente; Feedback: 1 a 5, de Nunca a Sempre, com "N/A · Não observei") e, no Feedback, perguntas
 * abertas opcionais. Perguntas com seção aparecem agrupadas sob o título da seção.
 * Em `previa`, os campos ficam desativados (tela de edição da coordenação). Cada pergunta de nota é
 * um grupo de opções (fieldset + legend), navegável pelo teclado. Os campos se chamam `q-1`, `q-2`...
 * na ordem das perguntas.
 */
export function FormularioLikert({
  tipo,
  conteudo,
  previa = false,
  prefixo = "q",
  respostas,
  comentario,
}: {
  tipo: TipoFormulario;
  conteudo: ConteudoFormulario;
  previa?: boolean;
  /** Prefixo dos nomes dos campos (permite mais de um formulário na mesma página). */
  prefixo?: string;
  /** Respostas já dadas (na ordem das perguntas), para editar uma resposta. */
  respostas?: RespostaAnterior[];
  comentario?: string | null;
}) {
  const escala = ESCALA_DO_TIPO[tipo];
  const comNA = aceitaNaoObservei(tipo);
  // Escala longa (Avaliação, 1 a 10): só as pontas têm rótulo, mostrado numa legenda acima das opções.
  const pontas = escala.length > 5 ? { min: escala[0], max: escala[escala.length - 1] } : null;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h3 className="text-lg font-semibold tracking-tight text-navy">{conteudo.titulo}</h3>
        {conteudo.instrucoes && <p className="mt-1 text-sm text-ink-secondary">{conteudo.instrucoes}</p>}
      </div>

      {AVISOS_FIXOS[tipo].length > 0 && (
        <ul className="flex flex-col gap-2">
          {AVISOS_FIXOS[tipo].map((aviso) => (
            <li
              key={aviso}
              className="flex items-start gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-ink-secondary"
            >
              <Info size={14} className="mt-0.5 shrink-0 text-petrol" aria-hidden="true" />
              {aviso}
            </li>
          ))}
        </ul>
      )}

      {gruposPorSecao(conteudo.perguntas).map((grupo, g) => (
        <section
          key={`${g}-${grupo.secao ?? ""}`}
          aria-label={grupo.secao ?? undefined}
          className="flex flex-col gap-5"
        >
          {grupo.secao && (
            <h4 className="border-b border-line pb-1.5 text-[13px] font-semibold uppercase tracking-wider text-petrol">
              {grupo.secao}
            </h4>
          )}
          {grupo.perguntas.map(({ pergunta: p, indice: i }) => {
            const { texto, itens } = partesDaDescricao(p.descricao);
            const nome = `${prefixo}-${i + 1}`;
            const anterior = respostas?.[i];

            if (p.tipo === "aberta") {
              const ajuda = `${nome}-ajuda`;
              return (
                <div key={`${i}-${p.titulo}`} className="rounded-xl border border-line p-4">
                  <label htmlFor={nome} className="block text-sm font-semibold text-navy">
                    {i + 1}. {p.titulo}
                  </label>
                  {texto && <p className="mt-0.5 text-xs text-ink-secondary">{texto}</p>}
                  <textarea
                    id={nome}
                    name={nome}
                    rows={4}
                    maxLength={LIMITES.textoResposta.max}
                    disabled={previa}
                    aria-describedby={ajuda}
                    defaultValue={anterior?.texto ?? undefined}
                    className="mt-2 block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink disabled:cursor-not-allowed"
                  />
                  <p id={ajuda} className="mt-1 text-[11px] text-ink-muted">
                    Opcional · até {LIMITES.textoResposta.max} caracteres.
                  </p>
                </div>
              );
            }

            return (
              <fieldset key={`${i}-${p.titulo}`} className="rounded-xl border border-line p-4">
                <legend className="px-1 text-sm font-semibold text-navy">
                  {i + 1}. {p.titulo}
                </legend>
                {texto && <p className="text-xs text-ink-secondary">{texto}</p>}
                {itens.length > 0 && (
                  <ul className="mt-1.5 list-disc pl-5 text-xs text-ink-secondary">
                    {itens.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
                {pontas && (
                  <p className="mt-3 flex justify-between gap-3 text-[11px] text-ink-secondary" aria-hidden="true">
                    <span>
                      {pontas.min.valor} = {pontas.min.rotulo}
                    </span>
                    <span>
                      {pontas.max.valor} = {pontas.max.rotulo}
                    </span>
                  </p>
                )}
                <div
                  className={`${pontas ? "mt-1.5" : "mt-3"} grid gap-1.5 ${
                    comNA
                      ? "grid-cols-3 sm:grid-cols-6"
                      : escala.length > 5
                        ? "grid-cols-5 sm:grid-cols-10"
                        : "grid-cols-5"
                  }`}
                >
                  {escala.map((e) => (
                    <label
                      key={e.valor}
                      className={`flex flex-col items-center gap-1 rounded-lg border border-line px-1 py-2 text-center has-[:checked]:border-petrol has-[:checked]:bg-active has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-petrol ${
                        previa ? "cursor-not-allowed" : "cursor-pointer hover:bg-bg"
                      }`}
                    >
                      <input
                        type="radio"
                        name={nome}
                        value={e.valor}
                        disabled={previa}
                        required={!previa}
                        defaultChecked={anterior?.nota === e.valor}
                        className="accent-petrol"
                      />
                      <span className="text-sm font-semibold text-navy">{e.valor}</span>
                      {/* Escala longa: o rótulo das pontas fica na legenda acima (aqui, só para leitores de tela). */}
                      {e.rotulo && (
                        <span
                          className={
                            pontas ? "sr-only" : "text-[10px] leading-tight text-ink-secondary [overflow-wrap:anywhere]"
                          }
                        >
                          {e.rotulo}
                        </span>
                      )}
                    </label>
                  ))}
                  {comNA && (
                    <label
                      className={`flex flex-col items-center gap-1 rounded-lg border border-dashed border-ink-muted/50 px-1 py-2 text-center has-[:checked]:border-solid has-[:checked]:border-petrol has-[:checked]:bg-active has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-petrol ${
                        previa ? "cursor-not-allowed" : "cursor-pointer hover:bg-bg"
                      }`}
                    >
                      <input
                        type="radio"
                        name={nome}
                        value={VALOR_NA}
                        disabled={previa}
                        required={!previa}
                        defaultChecked={anterior !== undefined && anterior.nota === null}
                        className="accent-petrol"
                      />
                      <span className="text-sm font-semibold text-navy">N/A</span>
                      <span className="text-[10px] leading-tight text-ink-secondary">{ROTULO_NA}</span>
                    </label>
                  )}
                </div>
              </fieldset>
            );
          })}
        </section>
      ))}

      {conteudo.permiteComentario && (
        <div>
          <label htmlFor={`${prefixo}-comentario`} className="block text-sm font-medium text-navy">
            Comentário (opcional)
          </label>
          {AVISO_COMENTARIO[tipo] && (
            <p
              id={`${prefixo}-comentario-aviso`}
              className="mt-1.5 flex items-start gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-ink-secondary"
            >
              <Info size={14} className="mt-0.5 shrink-0 text-petrol" aria-hidden="true" />
              {AVISO_COMENTARIO[tipo]}
            </p>
          )}
          <textarea
            id={`${prefixo}-comentario`}
            name={`${prefixo}-comentario`}
            aria-describedby={AVISO_COMENTARIO[tipo] ? `${prefixo}-comentario-aviso` : undefined}
            rows={3}
            maxLength={2000}
            disabled={previa}
            defaultValue={comentario ?? undefined}
            className="mt-1.5 block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink disabled:cursor-not-allowed"
          />
        </div>
      )}
    </div>
  );
}
