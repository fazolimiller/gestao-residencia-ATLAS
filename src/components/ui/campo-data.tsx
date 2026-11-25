"use client";

import { useEffect, useRef, useState } from "react";
import { brParaIso, isoParaBr, mascararDataBr } from "@/lib/datas";

/**
 * Campo de data sempre em dd/mm/aaaa, qualquer que seja o idioma do navegador (o campo de data nativo
 * mostra mm/dd/aaaa em navegadores em inglês). Envia "aaaa-mm-dd" em um campo escondido com o `name`.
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

  return (
    <>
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
        className={className}
        onChange={(e) => {
          const novo = mascararDataBr(e.target.value);
          setDigitado(novo);
          onChange?.(brParaIso(novo) ?? "");
        }}
        onBlur={() => {
          if (texto === "" || brParaIso(texto)) onBlur?.(brParaIso(texto) ?? "");
        }}
      />
      {name && <input type="hidden" name={name} value={iso} disabled={disabled} />}
    </>
  );
}
