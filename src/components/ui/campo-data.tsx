"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { brParaIso, isoParaBr, mascararDataBr } from "@/lib/datas";

/**
 * Campo de data sempre em dd/mm/aaaa, qualquer que seja o idioma do navegador (o campo de data nativo
 * mostra mm/dd/aaaa em navegadores em inglês). Envia "aaaa-mm-dd" em um campo escondido com o `name`.
 * O botão do calendário abre o seletor do navegador, que só devolve a data escolhida.
 */
export function CampoData({
  id,
  name,
  value,
  defaultValue = "",
  onChange,
  onBlur,
  required,
  disabled,
  className,
}: {
  id: string;
  name?: string;
  /** "aaaa-mm-dd" (modo controlado). */
  value?: string;
  /** "aaaa-mm-dd" (modo não controlado). */
  defaultValue?: string;
  /** Chamado a cada mudança com "aaaa-mm-dd", ou "" se o campo estiver vazio ou incompleto. */
  onChange?: (iso: string) => void;
  /** Chamado ao sair do campo, só se o texto for vazio ou uma data válida. */
  onBlur?: (iso: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const [digitado, setDigitado] = useState(isoParaBr(value ?? defaultValue));
  const campo = useRef<HTMLInputElement>(null);
  const seletor = useRef<HTMLInputElement>(null);

  const iso = brParaIso(digitado) ?? "";
  // No modo controlado, uma mudança vinda de fora (ex.: término calculado) substitui o texto.
  const texto = value !== undefined && value !== iso ? isoParaBr(value) : digitado;
  const valido = texto === "" ? !required : brParaIso(texto) !== null;

  useEffect(() => {
    campo.current?.setCustomValidity(valido ? "" : "Informe a data no formato dd/mm/aaaa.");
  }, [valido]);

  // form.reset() volta ao valor inicial, como nos campos comuns.
  useEffect(() => {
    const formulario = campo.current?.form;
    if (!formulario) return;
    const voltar = () => setDigitado(isoParaBr(defaultValue));
    formulario.addEventListener("reset", voltar);
    return () => formulario.removeEventListener("reset", voltar);
  }, [defaultValue]);

  function mudar(novo: string) {
    setDigitado(novo);
    onChange?.(brParaIso(novo) ?? "");
  }

  // A margem fica no conjunto, para o botão do calendário alinhar com o campo.
  const margem = className?.split(" ").filter((c) => /^mt-/.test(c)).join(" ");
  // Largura de uma data (dd/mm/aaaa + ícone), em vez de ocupar a coluna inteira.
  const classeCampo = `${className?.split(" ").filter((c) => !/^mt-/.test(c)).join(" ") ?? ""} w-full pr-10`;

  return (
    <div className={`relative w-full max-w-44 ${margem ?? ""}`}>
      <input
        ref={campo}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/aaaa"
        maxLength={10}
        value={texto}
        required={required}
        disabled={disabled}
        className={classeCampo}
        onChange={(e) => mudar(mascararDataBr(e.target.value))}
        onBlur={() => {
          if (texto === "" || brParaIso(texto)) onBlur?.(brParaIso(texto) ?? "");
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => seletor.current?.showPicker()}
        aria-label="Abrir calendário"
        className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-xl text-ink-muted hover:text-navy disabled:opacity-50"
      >
        <CalendarDays size={18} aria-hidden="true" />
      </button>
      {/* Só serve para abrir o calendário do navegador; fica invisível sobre o campo. */}
      <input
        ref={seletor}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={iso}
        onChange={(e) => mudar(isoParaBr(e.target.value))}
        className="pointer-events-none absolute inset-0 -z-10 opacity-0"
      />
      {name && <input type="hidden" name={name} value={iso} disabled={disabled} />}
    </div>
  );
}
