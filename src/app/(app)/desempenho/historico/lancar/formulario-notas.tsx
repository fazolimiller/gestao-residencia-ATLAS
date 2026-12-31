"use client";

import { useState, type ReactNode } from "react";
import { useFormulario } from "@/lib/use-formulario";
import type { ResidenteLancamento } from "@/lib/desempenho/consultas";
import {
  ANOS_RESIDENTE,
  CAMPOS_NOTA,
  DIMENSOES,
  notaTeorica,
  ROTULO_CAMPO,
  ROTULO_DIMENSAO,
  type CampoNota,
  type Dimensao,
} from "@/lib/desempenho/notas";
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

  const [recuperacoes, setRecuperacoes] = useState<Record<string, { marcada: boolean; nota: string }>>(() =>
    Object.fromEntries(
      residentes.flatMap((r) =>
        DIMENSOES.map((d) => [`${r.id}:${d}`, { marcada: r.recuperacoes[d] !== null, nota: paraTexto(r.recuperacoes[d]?.nota) }]),
      ),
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

  const recuperacao = (r: ResidenteLancamento, dimensao: Dimensao, inicial: number | null) => {
    const chave = `${r.id}:${dimensao}`;
    return (
      <CampoRecuperacao
        residente={r}
        dimensao={dimensao}
        inicial={inicial}
        valor={recuperacoes[chave] ?? { marcada: false, nota: "" }}
        notaMinima={notaMinima}
        aoMudar={(v) => setRecuperacoes((s) => ({ ...s, [chave]: v }))}
      />
    );
  };

  return (
    <form onSubmit={enviar} className="mt-4 flex flex-col gap-4">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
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
                    <tr key={r.id} className="align-top border-b border-line last:border-0">
                      <th scope="row" className="py-3.5 pr-3 text-left font-medium text-navy">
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
                      <td className="px-2 pb-2 pt-3.5 text-right tabular-nums">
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
                        {recuperacao(r, "teorica", teorica)}
                      </td>
                      {(["pratica", "etica"] as const).map((c) => (
                        <CelulaNota
                          key={c}
                          residente={r}
                          campo={c}
                          valor={valor(r.id, c)}
                          notaMinima={notaMinima}
                          aoMudar={(v) => setValores((s) => ({ ...s, [`${r.id}:${c}`]: v }))}
                        >
                          {recuperacao(r, c, nota(r.id, c))}
                        </CelulaNota>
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
        Enquanto a Prática provisória estiver ligada (em Quadrimestres), a Prática também vem de lá.
      </p>
      <p className="text-xs text-ink-muted">
        Recuperação: marque na dimensão em que a nota inicial foi insuficiente. Sem nota, aparece como pendente; com nota, ela
        substitui a inicial (mesmo que seja menor) e as duas ficam visíveis para o residente e a coordenação.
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
  children,
}: {
  residente: ResidenteLancamento;
  campo: CampoNota;
  valor: string;
  notaMinima: number;
  aoMudar: (v: string) => void;
  children?: ReactNode;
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
      {children}
    </td>
  );
}

/** Recuperação de uma dimensão: a caixa liga ou desliga; ligada, abre o campo da nota. Exige nota inicial. */
function CampoRecuperacao({
  residente,
  dimensao,
  inicial,
  valor,
  notaMinima,
  aoMudar,
}: {
  residente: ResidenteLancamento;
  dimensao: Dimensao;
  inicial: number | null;
  valor: { marcada: boolean; nota: string };
  notaMinima: number;
  aoMudar: (v: { marcada: boolean; nota: string }) => void;
}) {
  const alvo = `${ROTULO_DIMENSAO[dimensao]} de ${residente.nome}`;
  const nome = `${residente.id}:recuperacao-nota:${dimensao}`;
  const texto = valor.nota.trim();
  const lida = texto === "" ? null : lerNota(texto);
  const invalida = texto !== "" && lida === null;
  const insuficiente = inicial !== null && abaixoDoMinimo(inicial, notaMinima);
  const bloqueada = inicial === null && !valor.marcada;
  return (
    <div className={`mt-1.5 flex flex-col text-[11px] ${dimensao === "teorica" ? "items-end" : "items-start"}`}>
      <label
        className={`inline-flex items-center gap-1.5 whitespace-nowrap ${
          bloqueada ? "text-ink-muted" : insuficiente ? "font-semibold text-danger" : "text-ink-secondary"
        }`}
      >
        <input
          type="checkbox"
          name={`${residente.id}:recuperacao:${dimensao}`}
          value="sim"
          checked={valor.marcada}
          disabled={bloqueada}
          onChange={(e) => aoMudar({ ...valor, marcada: e.target.checked })}
          aria-label={`Recuperação em ${alvo}`}
          className="h-3.5 w-3.5 accent-petrol"
        />
        Recuperação
      </label>
      {valor.marcada && (
        <input
          name={nome}
          inputMode="decimal"
          autoComplete="off"
          placeholder="Nota"
          aria-label={`Nota da recuperação em ${alvo}`}
          value={valor.nota}
          onChange={(e) => aoMudar({ ...valor, nota: e.target.value })}
          aria-invalid={invalida || undefined}
          className={`mt-1 block w-20 rounded-lg border bg-surface px-2 py-1.5 text-right text-sm tabular-nums ${
            invalida ? "border-danger" : "border-line"
          } ${lida !== null && abaixoDoMinimo(lida, notaMinima) ? "font-semibold text-danger" : "text-ink"}`}
        />
      )}
    </div>
  );
}
