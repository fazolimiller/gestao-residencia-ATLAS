"use client";

import { useState } from "react";
import { useFormulario } from "@/lib/use-formulario";
import type { ResidenteLancamento } from "@/lib/desempenho/consultas";
import { ANOS_RESIDENTE, CAMPOS_NOTA, notaTeorica, ROTULO_CAMPO, type CampoNota } from "@/lib/desempenho/notas";
import { abaixoDoMinimo, formatarNota, lerNota } from "@/lib/desempenho/regras";
import { BotaoPrimario, Erro } from "@/components/ui/campos";

type Estado = { erro?: string; ok?: string };

const paraTexto = (n: number | null | undefined) => (n === null || n === undefined ? "" : formatarNota(n));

export function FormularioNotas({
  acao,
  residentes,
  notaMinima,
}: {
  acao: (anterior: Estado, dados: FormData) => Promise<Estado>;
  residentes: ResidenteLancamento[];
  notaMinima: number;
}) {
  const [estado, enviar, pendente] = useFormulario(acao, {});
  const [valores, setValores] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      residentes.flatMap((r) => CAMPOS_NOTA.map((c) => [`${r.id}:${c}`, paraTexto(r.notas?.[c])])),
    ),
  );

  if (residentes.length === 0) {
    return <p className="mt-4 text-sm text-ink-muted">Nenhum residente estava na residência neste quadrimestre.</p>;
  }

  const valor = (id: string, campo: CampoNota) => valores[`${id}:${campo}`] ?? "";
  const nota = (id: string, campo: CampoNota) => {
    const t = valor(id, campo).trim();
    return t === "" ? null : lerNota(t);
  };

  return (
    <form onSubmit={enviar} className="mt-4 flex flex-col gap-4">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <caption className="sr-only">Notas por residente no quadrimestre</caption>
          <thead className="border-b border-line text-xs text-ink-secondary">
            <tr>
              <th scope="col" className="py-2 pr-3 font-medium">Residente</th>
              <th scope="col" className="px-2 py-2 font-medium">{ROTULO_CAMPO.provaCoordenador}</th>
              <th scope="col" className="px-2 py-2 font-medium">{ROTULO_CAMPO.provaSba}</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold text-navy">Teórica</th>
              <th scope="col" className="px-2 py-2 font-semibold text-navy">{ROTULO_CAMPO.pratica}</th>
              <th scope="col" className="px-2 py-2 font-semibold text-navy">{ROTULO_CAMPO.etica}</th>
            </tr>
          </thead>
          {ANOS_RESIDENTE.map((ano) => {
            const doAno = residentes.filter((r) => r.anoResidente === ano);
            if (doAno.length === 0) return null;
            return (
              <tbody key={ano}>
                <tr>
                  <th
                    colSpan={6}
                    scope="colgroup"
                    className="pb-1 pt-4 text-left text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    {ano}
                  </th>
                </tr>
                {doAno.map((r) => {
                  const teorica = notaTeorica(nota(r.id, "provaCoordenador"), nota(r.id, "provaSba"));
                  return (
                    <tr key={r.id} className="border-b border-line last:border-0">
                      <th scope="row" className="py-2 pr-3 text-left font-medium text-navy">
                        {r.nome}
                      </th>
                      {(["provaCoordenador", "provaSba"] as const).map((c) => (
                        <CelulaNota
                          key={c}
                          residente={r}
                          campo={c}
                          valor={valor(r.id, c)}
                          notaMinima={notaMinima}
                          aoMudar={(v) => setValores((s) => ({ ...s, [`${r.id}:${c}`]: v }))}
                        />
                      ))}
                      <td className="px-2 py-2 text-right tabular-nums">
                        {teorica === null ? (
                          <span className="text-ink-muted" aria-label="Teórica: aguardando as duas provas">
                            —
                          </span>
                        ) : (
                          <span
                            className={`font-semibold ${abaixoDoMinimo(teorica, notaMinima) ? "text-danger" : "text-navy"}`}
                          >
                            {formatarNota(teorica)}
                          </span>
                        )}
                      </td>
                      {(["pratica", "etica"] as const).map((c) => (
                        <CelulaNota
                          key={c}
                          residente={r}
                          campo={c}
                          valor={valor(r.id, c)}
                          notaMinima={notaMinima}
                          aoMudar={(v) => setValores((s) => ({ ...s, [`${r.id}:${c}`]: v }))}
                        />
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>

      <p className="text-xs text-ink-muted">
        A Teórica é calculada (média das duas provas). A Ético-profissional normalmente vem da Avaliação
        (publicada pela tela de resultado da Avaliação); digite aqui só quando não houver Avaliação no quadrimestre.
      </p>
      <div aria-live="polite">
        <Erro mensagem={estado.erro} />
        {estado.ok && (
          <p role="status" className="text-sm text-success">
            {estado.ok}
          </p>
        )}
      </div>
      <div className="max-w-xs">
        <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Salvar notas"}</BotaoPrimario>
      </div>
    </form>
  );
}

function CelulaNota({
  residente,
  campo,
  valor,
  notaMinima,
  aoMudar,
}: {
  residente: ResidenteLancamento;
  campo: CampoNota;
  valor: string;
  notaMinima: number;
  aoMudar: (v: string) => void;
}) {
  const id = `${residente.id}:${campo}`;
  const texto = valor.trim();
  const lido = texto === "" ? null : lerNota(texto);
  const invalido = texto !== "" && lido === null;
  const abaixo = lido !== null && abaixoDoMinimo(lido, notaMinima);
  return (
    <td className="px-2 py-2">
      <label htmlFor={id} className="sr-only">
        {`${ROTULO_CAMPO[campo]} de ${residente.nome}`}
      </label>
      <input
        id={id}
        name={id}
        inputMode="decimal"
        autoComplete="off"
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        aria-invalid={invalido || undefined}
        className={`w-20 rounded-lg border bg-surface px-2 py-1.5 text-right text-sm tabular-nums ${
          invalido ? "border-danger" : "border-line"
        } ${abaixo ? "font-semibold text-danger" : "text-ink"}`}
      />
    </td>
  );
}
