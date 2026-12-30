import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import { formatarData } from "@/lib/datas";
import { ESCALA_FREQUENCIA, ROTULO_NA } from "@/lib/desempenho/formularios";
import type { Julgamento } from "@/lib/desempenho/rodadas";
import type { AvaliacaoParaJulgar, PerguntaDaRodada, RespostaParaJulgar } from "@/lib/desempenho/rodadas-consultas";
import { formatarNota } from "@/lib/desempenho/regras";
import { aprovarRespostasEmLote, julgarResposta } from "@/server/rodadas-acoes";
import { BotaoAcao } from "@/components/ui/botao-acao";

const SELO: Record<Julgamento, { rotulo: string; classe: string; Icone: typeof CheckCircle2 }> = {
  PENDING: { rotulo: "Aguardando julgamento", classe: "bg-warning/10 text-warning", Icone: CircleDashed },
  APPROVED: { rotulo: "Aprovada", classe: "bg-success/10 text-success", Icone: CheckCircle2 },
  INVALIDATED: { rotulo: "Invalidada", classe: "bg-danger/10 text-danger", Icone: XCircle },
};

export function SeloJulgamento({ julgamento }: { julgamento: Julgamento }) {
  const { rotulo, classe, Icone } = SELO[julgamento];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${classe}`}>
      <Icone size={12} aria-hidden="true" />
      {rotulo}
    </span>
  );
}

function rotuloNota(nota: number | null): string {
  if (nota === null) return `N/A · ${ROTULO_NA}`;
  const opcao = ESCALA_FREQUENCIA.find((e) => e.valor === nota);
  return opcao ? `${nota} · ${opcao.rotulo}` : String(nota);
}

/** Textos escritos na resposta (perguntas abertas e comentário), na ordem do formulário. */
export function textosDaResposta(resposta: RespostaParaJulgar, perguntas: PerguntaDaRodada[]): { titulo: string; texto: string }[] {
  const textos = perguntas.flatMap((p, i) =>
    p.tipo === "aberta" && resposta.itens[i].texto ? [{ titulo: p.titulo, texto: resposta.itens[i].texto! }] : [],
  );
  if (resposta.comentario) textos.push({ titulo: "Comentário", texto: resposta.comentario });
  return textos;
}

/**
 * A resposta inteira, como a coordenação a julga: o que foi marcado e escrito, sem quem respondeu.
 */
export function ConteudoResposta({ resposta, perguntas }: { resposta: RespostaParaJulgar; perguntas: PerguntaDaRodada[] }) {
  const textos = textosDaResposta(resposta, perguntas);
  return (
    <>
      <p className="text-xs text-ink-muted">Anônima · {formatarData(resposta.data)}</p>
      <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[minmax(0,1fr)_auto]">
        {perguntas.map((p, i) =>
          p.tipo === "nota" ? (
            <div key={p.id} className="contents">
              <dt className="text-ink-secondary">{p.titulo}</dt>
              <dd className="font-medium tabular-nums text-navy sm:text-right">{rotuloNota(resposta.itens[i].nota)}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {textos.length > 0 ? (
        <div className="mt-3 flex flex-col gap-2">
          {textos.map((t) => (
            <div key={t.titulo} className="rounded-lg bg-bg px-3 py-2">
              <p className="text-[11px] font-semibold text-ink-secondary">{t.titulo}</p>
              <p className="mt-0.5 whitespace-pre-line text-sm text-ink [overflow-wrap:anywhere]">{t.texto}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-xs text-ink-muted">Sem respostas abertas.</p>
      )}
    </>
  );
}

/**
 * Uma avaliação inteira, como a coordenação a julga: a nota (1 a 10) de cada pergunta, por seção, e
 * o comentário. Com "Manter", só a média copiada da avaliação anterior.
 */
export function ConteudoAvaliacao({
  resposta,
  perguntas,
  autor,
}: {
  resposta: AvaliacaoParaJulgar;
  perguntas: PerguntaDaRodada[];
  autor: string;
}) {
  const secoes: { secao: string | null; itens: { titulo: string; nota: number | null; id: string }[] }[] = [];
  perguntas.forEach((p, i) => {
    if (p.tipo !== "nota") return;
    const ultima = secoes.at(-1);
    const item = { titulo: p.titulo, nota: resposta.itens[i].nota, id: p.id };
    if (ultima && ultima.secao === p.secao) ultima.itens.push(item);
    else secoes.push({ secao: p.secao, itens: [item] });
  });
  return (
    <>
      <p className="text-xs text-ink-muted">
        {autor} · {formatarData(resposta.data)}
      </p>
      {resposta.mantida ? (
        <p className="mt-2 rounded-lg bg-bg px-3 py-2 text-sm text-ink">
          {resposta.mantida.pelaCoordenacao ? "A coordenação copiou a média" : "Manteve a média"} <strong className="tabular-nums text-navy">{formatarNota(resposta.mantida.media)}</strong>
          {resposta.mantida.rotulo ? ` da avaliação do ${resposta.mantida.rotulo}` : " da avaliação anterior"}, sem notas por
          pergunta.
        </p>
      ) : (
        <div className="mt-2 flex flex-col gap-3">
          {secoes.map((s, k) => (
            <div key={`${s.secao ?? "sem-secao"}-${k}`}>
              {s.secao && <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{s.secao}</p>}
              <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[minmax(0,1fr)_auto]">
                {s.itens.map((it) => (
                  <div key={it.id} className="contents">
                    <dt className="text-ink-secondary">{it.titulo}</dt>
                    <dd className="flex items-center gap-2 font-medium tabular-nums text-navy sm:justify-end">
                      <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-bg sm:block" aria-hidden="true">
                        <span className="block h-full rounded-full bg-petrol" style={{ width: `${(it.nota ?? 0) * 10}%` }} />
                      </span>
                      {it.nota ?? "—"}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      )}
      {resposta.comentario ? (
        <div className="mt-3 rounded-lg bg-bg px-3 py-2">
          <p className="text-[11px] font-semibold text-ink-secondary">Comentário</p>
          <p className="mt-0.5 whitespace-pre-line text-sm text-ink [overflow-wrap:anywhere]">{resposta.comentario}</p>
        </div>
      ) : (
        <p className="mt-3 text-xs text-ink-muted">Sem comentário.</p>
      )}
    </>
  );
}

const TEXTO_INVALIDAR = {
  FEEDBACK:
    "O formulário inteiro sai do resultado (notas e textos). Ele continua guardado, marcado como invalidado e visível só para a coordenação. Enquanto o feedback estiver aberto, dá para aprovar de novo.",
  EVALUATION:
    "A avaliação inteira sai da nota Ético-profissional e o residente nunca vê o comentário. Ela continua guardada, marcada como invalidada e visível só para a coordenação. Dá para aprovar de novo depois.",
} as const;

/**
 * Aprovar faz a resposta entrar no resultado; invalidar descarta o formulário inteiro do resultado
 * (ele continua guardado, marcado como invalidado). Enquanto o julgamento estiver aberto, a decisão
 * pode ser trocada; a que já foi tomada aparece como selo.
 */
export function AcoesJulgamento({
  resposta,
  rotulo,
  aberta,
  tipo = "FEEDBACK",
}: {
  resposta: { id: string; julgamento: Julgamento };
  /** Como a resposta é chamada nos botões, para leitores de tela (ex.: "a resposta 3"). */
  rotulo: string;
  aberta: boolean;
  tipo?: "FEEDBACK" | "EVALUATION";
}) {
  if (!aberta) return <SeloJulgamento julgamento={resposta.julgamento} />;
  const aprovar = resposta.julgamento === "PENDING" ? "Aprovar" : "Aprovar mesmo assim";
  return (
    <>
      {resposta.julgamento !== "PENDING" && <SeloJulgamento julgamento={resposta.julgamento} />}
      {resposta.julgamento !== "APPROVED" && (
        <BotaoAcao
          acao={julgarResposta.bind(null, resposta.id, "APPROVED")}
          rotulo={aprovar}
          rotuloAcessivel={`${aprovar} ${rotulo}`}
          variante="secundario"
        />
      )}
      {resposta.julgamento !== "INVALIDATED" && (
        <BotaoAcao
          acao={julgarResposta.bind(null, resposta.id, "INVALIDATED")}
          rotulo="Invalidar"
          rotuloAcessivel={`Invalidar ${rotulo}`}
          variante="discreto"
          perigo
          tituloConfirmacao={`Invalidar ${rotulo}?`}
          confirmacao={TEXTO_INVALIDAR[tipo]}
        />
      )}
    </>
  );
}

/**
 * Aprova de uma vez as respostas da lista filtrada que aguardam julgamento. Útil com o filtro "Só sem
 * texto": notas sem comentário raramente precisam de leitura cuidadosa.
 */
export function AprovarEmLote({ rodadaId, ids, descricao }: { rodadaId: string; ids: string[]; descricao: string }) {
  if (ids.length === 0) return null;
  const rotulo = ids.length === 1 ? "Aprovar 1 aguardando" : `Aprovar ${ids.length} aguardando`;
  return (
    <BotaoAcao
      acao={aprovarRespostasEmLote.bind(null, rodadaId, ids)}
      rotulo={rotulo}
      rotuloAcessivel={`${rotulo} nesta lista`}
      variante="primario"
      tituloConfirmacao={ids.length === 1 ? "Aprovar 1 resposta?" : `Aprovar ${ids.length} respostas?`}
      confirmacao={`${descricao} Elas passam a contar no resultado. Dá para invalidar uma a uma depois, se precisar.`}
    />
  );
}
