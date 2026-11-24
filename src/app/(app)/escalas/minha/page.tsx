import type { Metadata } from "next";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { formatarDiaCalendario } from "@/lib/datas";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { ROTULO_TIPO_PLANTAO } from "@/lib/escala/descricao";
import { diaIso, paraDate } from "@/lib/escala/servico";

export const metadata: Metadata = { title: "Minha escala" };

function Lista({ vazio, children }: { vazio: string; children: React.ReactNode[] }) {
  return children.length === 0 ? (
    <p>{vazio}</p>
  ) : (
    <ul className="flex flex-col gap-1.5">{children}</ul>
  );
}

export default async function MinhaEscala() {
  const usuario = await exigirUsuario();
  const perfil = await db.residentProfile.findUnique({
    where: { userId: usuario.id },
    select: { year: true },
  });

  if (!perfil) {
    return (
      <>
        <CabecalhoPagina titulo="Minha escala" descricao="Seus plantões, estágios e folgas." />
        <Cartao titulo="Somente para residentes">
          Esta tela mostra a escala pessoal de residentes. Use Plantões e Escalas diárias para ver a escala geral.
        </Cartao>
      </>
    );
  }

  const hoje = paraDate(new Date().toISOString().slice(0, 10));
  const [periodos, plantoes, diarias, folgas] = await Promise.all([
    db.rotation.findMany({
      where: { residentId: usuario.id, endDate: { gte: hoje } },
      orderBy: { startDate: "asc" },
      take: 4,
      select: { id: true, type: true, startDate: true, endDate: true, site: { select: { name: true, kind: true } } },
    }),
    db.shiftAssignment.findMany({
      where: { residentId: usuario.id, shift: { date: { gte: hoje }, status: "PUBLISHED" } },
      orderBy: { shift: { date: "asc" } },
      take: 20,
      select: { id: true, shift: { select: { date: true, kind: true, site: { select: { name: true } } } } },
    }),
    db.dailyAssignment.findMany({
      where: { residentId: usuario.id, date: { gte: hoje }, status: "PUBLISHED" },
      orderBy: { date: "asc" },
      take: 20,
      select: { id: true, date: true, site: { select: { name: true } } },
    }),
    // Folgas planejadas só aparecem quando o plantão de origem já foi publicado.
    db.leaveRequest.findMany({
      where: {
        residentId: usuario.id,
        status: "APPROVED",
        endDate: { gte: hoje },
        OR: [{ shiftAssignmentId: null }, { shiftAssignment: { shift: { status: "PUBLISHED" } } }],
      },
      orderBy: { startDate: "asc" },
      take: 20,
      select: { id: true, startDate: true, endDate: true, origin: true, leaveType: true },
    }),
  ]);

  const atual = periodos.find((p) => diaIso(p.startDate) <= diaIso(hoje) && diaIso(p.endDate) >= diaIso(hoje));

  return (
    <>
      <CabecalhoPagina titulo="Minha escala" descricao={`Residente ${perfil.year}. Mostra só o que já foi publicado.`} />
      <div className="grid gap-4 md:grid-cols-2">
        <Cartao titulo="Estágio atual e próximos">
          <p className="mb-2 font-medium text-navy">
            {atual ? (atual.type === "VACATION" ? "Em férias" : `Agora: ${atual.site?.name}`) : "Sem estágio ou férias hoje."}
          </p>
          <Lista vazio="Nenhum estágio cadastrado.">
            {periodos.map((p) => (
              <li key={p.id}>
                {p.type === "VACATION" ? "Férias" : p.site?.name} · {formatarDiaCalendario(p.startDate)} a {formatarDiaCalendario(p.endDate)}
              </li>
            ))}
          </Lista>
        </Cartao>
        <Cartao titulo="Próximos plantões">
          <Lista vazio="Nenhum plantão publicado para você.">
            {plantoes.map((a) => (
              <li key={a.id}>
                {formatarDiaCalendario(a.shift.date)} · {ROTULO_TIPO_PLANTAO[a.shift.kind]} · {a.shift.site.name}
              </li>
            ))}
          </Lista>
        </Cartao>
        <Cartao titulo="Escalas diárias">
          <Lista vazio="Nenhuma escala diária publicada para você.">
            {diarias.map((d) => (
              <li key={d.id}>{formatarDiaCalendario(d.date)} · {d.site.name}</li>
            ))}
          </Lista>
        </Cartao>
        <Cartao titulo="Folgas">
          <Lista vazio="Nenhuma folga prevista.">
            {folgas.map((f) => (
              <li key={f.id}>
                {formatarDiaCalendario(f.startDate)}
                {f.endDate.getTime() !== f.startDate.getTime() ? ` a ${formatarDiaCalendario(f.endDate)}` : ""}
                {" · "}{f.origin === "PLANNED" ? "Folga planejada" : (f.leaveType ?? "Folga aprovada")}
              </li>
            ))}
          </Lista>
        </Cartao>
      </div>
    </>
  );
}
