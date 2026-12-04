import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import { formatarData } from "@/lib/datas";
import { ESCALA_FREQUENCIA, ROTULO_NA } from "@/lib/desempenho/formularios";
import type { Julgamento } from "@/lib/desempenho/rodadas";
import type { PerguntaDaRodada, RespostaParaJulgar } from "@/lib/desempenho/rodadas-consultas";
import { julgarRespostaFeedback } from "@/server/rodadas-acoes";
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

/**
 * Uma resposta do Feedback como a coordenação a julga: o que foi marcado e escrito, sem quem
 * respondeu. Aprovar faz a resposta entrar no resultado; invalidar descarta o formulário inteiro
 * do resultado (ele continua guardado, marcado como invalidado). Enquanto a rodada está aberta, a
 * decisão pode ser trocada.
 */
export function RespostaParaJulgarCartao({
  resposta,
  perguntas,
  numero,
  aberta,
}: {
  resposta: RespostaParaJulgar;
  perguntas: PerguntaDaRodada[];
  numero: number;
  aberta: boolean;
}) {
  const textos = perguntas.flatMap((p, i) =>
    p.tipo === "aberta" && resposta.itens[i].texto ? [{ titulo: p.titulo, texto: resposta.itens[i].texto! }] : [],
  );
  if (resposta.comentario) textos.push({ titulo: "Comentário", texto: resposta.comentario });

  return (
    <article
      aria-label={`Resposta ${numero}`}
      className={`rounded-xl border px-4 py-3 ${resposta.julgamento === "PENDING" ? "border-warning/40" : "border-line"}`}
    >
      <header className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-semibold text-navy">Resposta {numero}</h4>
        <span className="text-xs text-ink-muted">Anônima · {formatarData(resposta.data)}</span>
        <span className="sm:ml-auto">
          <SeloJulgamento julgamento={resposta.julgamento} />
        </span>
      </header>

      <dl className="mt-3 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[minmax(0,1fr)_auto]">
        {perguntas.map((p, i) =>
          p.tipo === "nota" ? (
            <div key={p.id} className="contents">
              <dt className="text-ink-secondary">{p.titulo}</dt>
              <dd className="font-medium tabular-nums text-navy sm:text-right">{rotuloNota(resposta.itens[i].nota)}</dd>
            </div>
          ) : null,
        )}
      </dl>

      {textos.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {textos.map((t) => (
            <div key={t.titulo} className="rounded-lg bg-bg px-3 py-2">
              <p className="text-[11px] font-semibold text-ink-secondary">{t.titulo}</p>
              <p className="mt-0.5 whitespace-pre-line text-sm text-ink [overflow-wrap:anywhere]">{t.texto}</p>
            </div>
          ))}
        </div>
      )}
      {textos.length === 0 && <p className="mt-3 text-xs text-ink-muted">Sem respostas abertas.</p>}

      {aberta && (
        <div className="mt-3 flex flex-wrap gap-2">
          {resposta.julgamento !== "APPROVED" && (
            <BotaoAcao
              acao={julgarRespostaFeedback.bind(null, resposta.id, "APPROVED")}
              rotulo={resposta.julgamento === "PENDING" ? "Aprovar" : "Aprovar mesmo assim"}
              variante="secundario"
            />
          )}
          {resposta.julgamento !== "INVALIDATED" && (
            <BotaoAcao
              acao={julgarRespostaFeedback.bind(null, resposta.id, "INVALIDATED")}
              rotulo="Invalidar"
              variante="discreto"
              perigo
              tituloConfirmacao={`Invalidar a resposta ${numero}?`}
              confirmacao="O formulário inteiro sai do resultado (notas e textos). Ele continua guardado, marcado como invalidado e visível só para a coordenação. Enquanto o feedback estiver aberto, dá para aprovar de novo."
            />
          )}
        </div>
      )}
    </article>
  );
}
