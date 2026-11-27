import { DIMENSOES, ROTULO_DIMENSAO, variacao, type AbaHistorico, type Dimensao } from "@/lib/desempenho/notas";
import { abaixoDoMinimo, formatarNota, rotuloQuadrimestre } from "@/lib/desempenho/regras";

const COR_DIMENSAO: Record<Dimensao, string> = {
  teorica: "var(--atlas-navy)",
  pratica: "var(--atlas-petrol)",
  etica: "var(--atlas-gold)",
};

/** Três cartões (um por dimensão) com a média do ano e a variação entre os dois últimos quadrimestres. */
export function CartoesDimensao({ aba, notaMinima }: { aba: AbaHistorico; notaMinima: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {DIMENSOES.map((d) => {
        const m = aba.medias[d];
        const v = variacao(aba, d);
        const abaixo = m.media !== null && abaixoDoMinimo(m.media, notaMinima);
        return (
          <section key={d} aria-label={`${ROTULO_DIMENSAO[d]} em ${aba.anoResidente}`} className="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <p className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: COR_DIMENSAO[d] }} aria-hidden="true" />
                {ROTULO_DIMENSAO[d]}
              </span>
              <span>{aba.anoResidente}</span>
            </p>
            <p className={`mt-1.5 text-3xl font-semibold tabular-nums tracking-tight ${abaixo ? "text-danger" : "text-navy"}`}>
              {m.media === null ? "—" : formatarNota(m.media)}
              {abaixo && <span className="sr-only"> (abaixo da nota mínima)</span>}
            </p>
            <p className="mt-0.5 text-[12.5px] text-ink-secondary">
              {m.media === null ? (
                "Sem notas neste ano"
              ) : v ? (
                <>
                  <span className={`font-semibold ${v.valor > 0 ? "text-success" : v.valor < 0 ? "text-danger" : "text-ink-secondary"}`}>
                    {v.valor > 0 ? "▲" : v.valor < 0 ? "▼" : "="} {formatarNota(Math.abs(v.valor))}
                  </span>{" "}
                  em relação ao {rotuloQuadrimestre(v.desde)}
                </>
              ) : (
                `Média de ${m.quantidade} quadrimestre${m.quantidade === 1 ? "" : "s"}`
              )}
            </p>
          </section>
        );
      })}
    </div>
  );
}

/** Gráfico de linha da residência inteira (R1 a R3, nove quadrimestres) com a linha da nota mínima. */
export function GraficoResidencia({ abas, notaMinima }: { abas: AbaHistorico[]; notaMinima: number }) {
  const pontos = abas.flatMap((a) => a.linhas.map((l) => ({ ano: a.anoResidente, q: l.quadrimestre, dims: l.dimensoes })));
  const valores = pontos.flatMap((p) => DIMENSOES.map((d) => p.dims[d])).filter((v): v is number => v !== null);
  if (valores.length === 0) return null;
  const W = 880;
  const H = 220;
  const L = 36;
  const R = 14;
  const T = 12;
  const B = 40;
  const piso = Math.min(5, Math.floor(Math.min(...valores, notaMinima)));
  const x = (i: number) => L + (i * (W - L - R)) / (pontos.length - 1);
  const y = (v: number) => T + ((10 - v) / (10 - piso)) * (H - T - B);
  const marcas = Array.from({ length: 10 - piso + 1 }, (_, i) => piso + i);
  const descricao = DIMENSOES.map((d) => {
    const lista = pontos.filter((p) => p.dims[d] !== null).map((p) => `${p.ano} ${p.q}º ${formatarNota(p.dims[d]!)}`);
    return `${ROTULO_DIMENSAO[d]}: ${lista.length ? lista.join(", ") : "sem notas"}`;
  }).join(". ");

  return (
    <section aria-labelledby="t-evolucao" className="rounded-2xl border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-4">
        <h2 id="t-evolucao" className="text-base font-semibold tracking-tight text-navy">
          Evolução na residência
        </h2>
        <span className="text-xs text-ink-muted">R1 a R3, por quadrimestre</span>
      </div>
      <div className="px-3 pb-2 pt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Notas por quadrimestre. ${descricao}.`}>
          {marcas.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--atlas-border)" />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--atlas-text-muted)">
                {v}
              </text>
            </g>
          ))}
          <line x1={L} x2={W - R} y1={y(notaMinima)} y2={y(notaMinima)} stroke="var(--atlas-danger)" strokeDasharray="5 4" />
          {pontos.map((p, i) => (
            <text key={i} x={x(i)} y={H - B + 18} textAnchor="middle" fontSize="10.5" fill="var(--atlas-text-muted)">
              {p.q}º
            </text>
          ))}
          {(["R1", "R2", "R3"] as const).map((a, k) => (
            <text key={a} x={(x(k * 3) + x(k * 3 + 2)) / 2} y={H - 6} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--atlas-text-secondary)">
              {a}
            </text>
          ))}
          {DIMENSOES.map((d) => {
            const pts = pontos
              .map((p, i) => (p.dims[d] === null ? null : ([x(i), y(p.dims[d]!)] as const)))
              .filter((p): p is readonly [number, number] => p !== null);
            return (
              <g key={d}>
                {pts.length > 1 && (
                  <path d={pts.map((p, i) => `${i ? "L" : "M"}${p[0]} ${p[1]}`).join(" ")} fill="none" stroke={COR_DIMENSAO[d]} strokeWidth="2.4" />
                )}
                {pts.map((p, i) => (
                  <circle key={i} cx={p[0]} cy={p[1]} r="3.6" fill="var(--atlas-surface)" stroke={COR_DIMENSAO[d]} strokeWidth="2" />
                ))}
              </g>
            );
          })}
        </svg>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 px-5 pb-4 text-xs text-ink-secondary" aria-hidden="true">
        {DIMENSOES.map((d) => (
          <li key={d} className="inline-flex items-center gap-1.5">
            <span className="h-[3px] w-3.5 rounded" style={{ background: COR_DIMENSAO[d] }} />
            {ROTULO_DIMENSAO[d]}
          </li>
        ))}
        <li className="inline-flex items-center gap-1.5">
          <span className="w-3.5 border-t-2 border-dashed border-danger" />
          Mínimo {formatarNota(notaMinima)}
        </li>
      </ul>
    </section>
  );
}

/** Minilinha dos três quadrimestres do ano (média das dimensões lançadas), para a visão da turma. */
export function MiniLinha({ aba, notaMinima }: { aba: AbaHistorico; notaMinima: number }) {
  const valores = aba.linhas.map((l) => {
    const vs = DIMENSOES.map((d) => l.dimensoes[d]).filter((v): v is number => v !== null);
    return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
  });
  const W = 72;
  const H = 22;
  const y = (v: number) => H - 3 - ((Math.max(5, v) - 5) / 5) * (H - 6);
  const ok = valores
    .map((v, i) => (v === null ? null : ([6 + (i * (W - 12)) / 2, y(v)] as const)))
    .filter((p): p is readonly [number, number] => p !== null);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="inline-block align-middle">
      <line x1="0" x2={W} y1={y(notaMinima)} y2={y(notaMinima)} stroke="var(--atlas-danger)" strokeOpacity="0.35" strokeDasharray="2 2" />
      {ok.length > 1 && <path d={ok.map((p, i) => `${i ? "L" : "M"}${p[0]} ${p[1]}`).join(" ")} fill="none" stroke="var(--atlas-petrol)" strokeWidth="1.8" />}
      {ok.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r="2.4" fill="var(--atlas-navy)" />
      ))}
    </svg>
  );
}
