import { Info } from "lucide-react";
import {
  AVISOS_FIXOS,
  ESCALA_LIKERT,
  partesDaDescricao,
  type ConteudoFormulario,
  type TipoFormulario,
} from "@/lib/desempenho/formularios";

/**
 * Formulário de notas de 1 a 5 como quem responde o vê. Em `previa`, os campos ficam desativados
 * (tela de edição da coordenação); nos passos 3.4 e 3.5 o mesmo componente recebe as respostas.
 * Cada pergunta é um grupo de opções (fieldset + legend), navegável pelo teclado.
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
  /** Notas já dadas (na ordem das perguntas), para editar uma resposta. */
  respostas?: number[];
  comentario?: string | null;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h3 className="text-lg font-semibold tracking-tight text-navy">{conteudo.titulo}</h3>
        {conteudo.instrucoes && <p className="mt-1 text-sm text-ink-secondary">{conteudo.instrucoes}</p>}
      </div>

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

      {conteudo.perguntas.map((p, i) => {
        const { texto, itens } = partesDaDescricao(p.descricao);
        const nome = `${prefixo}-${i + 1}`;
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
            <div className="mt-3 grid grid-cols-5 gap-1.5">
              {ESCALA_LIKERT.map((e) => (
                <label
                  key={e.valor}
                  className={`flex flex-col items-center gap-1 rounded-lg border border-line px-1 py-2 text-center has-[:checked]:border-petrol has-[:checked]:bg-active ${
                    previa ? "cursor-not-allowed" : "cursor-pointer hover:bg-bg"
                  }`}
                >
                  <input
                    type="radio"
                    name={nome}
                    value={e.valor}
                    disabled={previa}
                    required={!previa}
                    defaultChecked={respostas?.[i] === e.valor}
                    className="accent-petrol"
                  />
                  <span className="text-sm font-semibold text-navy">{e.valor}</span>
                  <span className="text-[10px] leading-tight text-ink-secondary">{e.rotulo}</span>
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}

      {conteudo.permiteComentario && (
        <div>
          <label htmlFor={`${prefixo}-comentario`} className="block text-sm font-medium text-navy">
            Comentário (opcional)
          </label>
          <textarea
            id={`${prefixo}-comentario`}
            name={`${prefixo}-comentario`}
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
