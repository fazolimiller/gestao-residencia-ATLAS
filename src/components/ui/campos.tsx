"use client";

import { useState, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { CampoData } from "./campo-data";

const CLASSE_CAMPO =
  "mt-1.5 block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted";

export function Campo({
  rotulo,
  id,
  ...props
}: { rotulo: string; id: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-navy">
        {rotulo}
      </label>
      {props.type === "date" ? (
        // Datas sempre em dd/mm/aaaa (o campo nativo segue o idioma do navegador).
        <CampoData
          id={id}
          name={props.name ?? id}
          defaultValue={typeof props.defaultValue === "string" ? props.defaultValue : undefined}
          required={props.required}
          disabled={props.disabled}
          className={CLASSE_CAMPO}
        />
      ) : (
        <input id={id} name={id} className={CLASSE_CAMPO} {...props} />
      )}
    </div>
  );
}

export function CampoSelect({
  rotulo,
  id,
  opcoes,
  ajuda,
  ...props
}: {
  rotulo: string;
  id: string;
  opcoes: { valor: string; rotulo: string }[];
  ajuda?: string;
} & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-navy">
        {rotulo}
      </label>
      <select id={id} name={id} className={CLASSE_CAMPO} {...props}>
        {opcoes.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.rotulo}
          </option>
        ))}
      </select>
      {ajuda && <p className="mt-1 text-xs text-ink-muted">{ajuda}</p>}
    </div>
  );
}

export function AreaTexto({
  rotulo,
  id,
  ...props
}: { rotulo: string; id: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-navy">
        {rotulo}
      </label>
      <textarea id={id} name={id} rows={4} className={CLASSE_CAMPO} {...props} />
    </div>
  );
}

/** Campo de senha com botão para mostrar ou ocultar o que foi digitado. */
export function CampoSenha({
  rotulo,
  id,
  ...props
}: { rotulo: string; id: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visivel, setVisivel] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-navy">
        {rotulo}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visivel ? "text" : "password"}
          className={`${CLASSE_CAMPO} pr-12`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisivel((v) => !v)}
          aria-pressed={visivel}
          aria-label={`${visivel ? "Ocultar" : "Mostrar"} ${rotulo.toLowerCase()}`}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-ink-muted hover:bg-bg hover:text-navy"
        >
          {visivel ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

export function Erro({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger/5 px-3.5 py-2.5 text-sm text-danger"
    >
      <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{mensagem}</span>
    </p>
  );
}

export function BotaoPrimario({
  children,
  pendente,
}: {
  children: React.ReactNode;
  pendente?: boolean;
}) {
  return (
    <button
      type="submit"
      disabled={pendente}
      className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 py-3 text-sm font-semibold text-white shadow-card hover:bg-navy/90 hover:shadow-realce disabled:opacity-70"
    >
      {pendente && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
