import type { Metadata } from "next";
import { TriangleAlert } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { paraDate } from "@/lib/escala/servico";
import { confirmarRegrasExemplo, recalcularFolgas } from "@/server/escala-acoes";
import { EditorRegras, type CelulaRegra } from "./editor-regras";
import { anoDaCasa } from "@/lib/virada-ano";

export const metadata: Metadata = { title: "Regras de folga" };

const ROTULO_TIPO: Record<string, string> = {
  SATURDAY: "Plantão no sábado",
  SUNDAY: "Plantão no domingo",
  HOLIDAY: "Plantão em feriado",
  NIGHT_SHIFT: "Plantão noturno",
};
const fmt = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const dias = (n: unknown) => (n === 1 ? "1 dia" : `${Number(n)} dias`);

export default async function RegrasFolga() {
  await exigirPermissao("configuracoes.gerenciar");
  const hoje = hojeBrasil();
  const [regras, plantoesAdiante, historico] = await Promise.all([
    db.leaveRule.findMany(),
    db.shiftAssignment.count({ where: { shift: { date: { gte: paraDate(hoje) } } } }),
    db.auditLog.findMany({
      where: { action: { in: ["regra_folga.editada", "regra_folga.confirmada", "folgas.recalculadas"] } },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, action: true, summary: true, createdAt: true, actorId: true },
    }),
  ]);
  const atores = new Map(
    (
      await db.user.findMany({
        where: { id: { in: [...new Set(historico.map((h) => h.actorId).filter((x): x is string => !!x))] } },
        select: { id: true, name: true },
      })
    ).map((u) => [u.id, u.name]),
  );

  // Regras de folga valem para R1 a R3 (não há regra para Externos).
  const iniciais: CelulaRegra[] = regras.flatMap((r) => {
    const ano = anoDaCasa(r.year);
    return ano ? [{ ano, tipoDia: r.dayType, dias: r.offsetDays, ativa: r.active, exemplo: r.isExample }] : [];
  });
  const nExemplos = regras.filter((r) => r.isExample).length;

  function descrever(h: (typeof historico)[number]) {
    const s = (h.summary ?? {}) as Record<string, unknown>;
    if (h.action === "folgas.recalculadas") return <><b className="font-semibold text-navy">Folgas recalculadas</b>: {String(s.atribuicoes ?? 0)} plantões</>;
    if (h.action === "regra_folga.confirmada") return <><b className="font-semibold text-navy">Valores de exemplo confirmados</b>: {String(s.regras ?? 0)} regras</>;
    return (
      <>
        <b className="font-semibold text-navy">
          {String(s.ano)} · {ROTULO_TIPO[String(s.tipoDia)] ?? "Regra"}
        </b>
        : {s.antes !== undefined ? `${dias(s.antes)} → ${dias(s.dias)}` : dias(s.dias)}
      </>
    );
  }

  return (
    <>
      <CabecalhoPagina
        titulo="Regras de folga"
        descricao="Quantos dias depois de cada plantão o residente folga. Ao escalar um plantão, a folga planejada é criada por estas regras."
      />

      {nExemplos > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/5 px-4 py-2.5 text-sm text-warning">
          <span className="flex items-center gap-2">
            <TriangleAlert size={16} aria-hidden="true" />
            <span>
              <b>
                {nExemplos} regra{nExemplos > 1 ? "s" : ""}
              </b>{" "}
              ainda {nExemplos > 1 ? "são valores" : "é valor"} de exemplo e não {nExemplos > 1 ? "foram confirmadas" : "foi confirmada"} pela
              coordenação.
            </span>
          </span>
          <BotaoAcao
            acao={confirmarRegrasExemplo}
            rotulo="Confirmar valores atuais"
            mostrarSucesso
            tituloConfirmacao="Confirmar os valores de exemplo?"
            confirmacao="As regras marcadas como exemplo passam a valer como definidas pela coordenação, com os números que estão na tabela."
          />
        </div>
      )}

      <EditorRegras
        iniciais={iniciais}
        hoje={hoje}
        lateral={
          <>
            <section aria-labelledby="t-aplicar" className="rounded-2xl border border-line bg-surface p-5 shadow-card">
              <h2 id="t-aplicar" className="text-base font-semibold tracking-tight text-navy">Aplicar aos plantões já escalados</h2>
              <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">
                Depois de mudar as regras, recalcule as folgas planejadas dos plantões de hoje em diante. Folgas que cairiam em
                férias não são criadas.
              </p>
              <p className="mt-3 text-[13px] text-ink-secondary">
                <span className="text-2xl font-semibold tabular-nums tracking-tight text-navy">{plantoesAdiante}</span> plantõe
                {plantoesAdiante === 1 ? "" : "s"} de hoje em diante {plantoesAdiante === 1 ? "será recalculado" : "serão recalculados"}.
              </p>
              <div className="mt-3">
                <BotaoAcao
                  acao={recalcularFolgas}
                  rotulo="Recalcular folgas"
                  mostrarSucesso
                  confirmacao={`Recalcular as folgas planejadas de ${plantoesAdiante} plantão(ões) de hoje em diante?`}
                />
              </div>
            </section>

            <section aria-labelledby="t-mudancas" className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
              <h2 id="t-mudancas" className="px-5 pb-3 pt-4 text-base font-semibold tracking-tight text-navy">Últimas mudanças</h2>
              {historico.length === 0 ? (
                <p className="border-t border-line px-5 py-4 text-[13px] text-ink-secondary">Nenhuma mudança registrada ainda.</p>
              ) : (
                <ul className="border-t border-line">
                  {historico.map((h) => (
                    <li key={h.id} className="border-b border-line px-5 py-2.5 text-[13px] text-ink-secondary last:border-0">
                      {descrever(h)}
                      <span className="block text-xs text-ink-muted">
                        {(h.actorId && atores.get(h.actorId)) ?? "—"} · {fmt.format(h.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        }
      />
    </>
  );
}
