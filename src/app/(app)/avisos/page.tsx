import type { Metadata } from "next";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { formatarData, formatarDiaCalendario } from "@/lib/datas";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { avisoExpirado, rotuloPublico } from "@/lib/avisos";
import { destinatariosDoAviso, filtroDeAvisosVisiveis, hojeBrasil } from "@/lib/avisos-servidor";
import { AvisoItem, type ItemAviso } from "./aviso-item";
import { FormularioAviso } from "./formulario-aviso";

export const metadata: Metadata = { title: "Avisos" };

function diaIso(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default async function Avisos() {
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "aviso.publicar");
  const hoje = hojeBrasil();

  const avisos = await db.announcement.findMany({
    where: await filtroDeAvisosVisiveis(usuario),
    orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }],
    take: 100,
    include: {
      author: { select: { name: true } },
      reads: { select: { userId: true } },
    },
  });

  const itens: ItemAviso[] = [];
  for (const a of avisos) {
    const publico = { audience: a.audience, targetYear: a.targetYear, targetRole: a.targetRole };
    const expiraEm = a.expiresAt ? diaIso(a.expiresAt) : null;

    let gestao: ItemAviso["gestao"];
    if (coordenacao) {
      const destinatarios = await destinatariosDoAviso(publico, a.authorId);
      const leram = new Set(a.reads.map((r) => r.userId));
      gestao = {
        lidos: destinatarios.filter((d) => leram.has(d.id)).length,
        total: destinatarios.length,
        faltam: destinatarios.filter((d) => !leram.has(d.id)).map((d) => d.name),
        valores: {
          id: a.id,
          titulo: a.title,
          texto: a.body,
          categoria: a.category,
          dataEvento: a.eventDate ? diaIso(a.eventDate) : "",
          publico: a.audience,
          ano: a.targetYear ?? "ME1",
          perfil: a.targetRole ?? "RESIDENT",
          fixado: a.pinned,
          expiraEm: expiraEm ?? "",
        },
      };
    }

    itens.push({
      id: a.id,
      titulo: a.title,
      texto: a.body,
      categoria: a.category,
      publicoRotulo: rotuloPublico(publico),
      publicadoEm: formatarData(a.publishedAt),
      autor: a.author.name,
      dataEvento: a.eventDate ? formatarDiaCalendario(a.eventDate) : null,
      fixado: a.pinned,
      expirado: avisoExpirado(expiraEm, hoje),
      expiraEm: a.expiresAt ? formatarDiaCalendario(a.expiresAt) : null,
      lido: coordenacao ? true : a.reads.some((r) => r.userId === usuario.id),
      gestao,
    });
  }

  const naoLidos = itens.filter((i) => !i.lido).length;

  return (
    <>
      <CabecalhoPagina
        titulo="Avisos"
        descricao="Comunicados da coordenação: provas, obrigações da residência e eventos."
      />

      {!coordenacao && naoLidos > 0 && (
        <p role="status" className="mb-4 text-sm font-medium text-petrol-text">
          {naoLidos} aviso{naoLidos > 1 ? "s" : ""} não lido{naoLidos > 1 ? "s" : ""}. Abra para marcar como lido.
        </p>
      )}

      <div className={`grid gap-6 ${coordenacao ? "xl:grid-cols-[minmax(0,1fr)_26rem]" : ""}`}>
        <section aria-label="Lista de avisos">
          {itens.length === 0 ? (
            <Cartao titulo="Nenhum aviso por enquanto">
              {coordenacao ? "Use o formulário ao lado para publicar o primeiro aviso." : "Quando a coordenação publicar um aviso para você, ele aparece aqui."}
            </Cartao>
          ) : (
            <ul className="flex flex-col gap-3">
              {itens.map((item) => (
                <AvisoItem key={item.id} item={item} />
              ))}
            </ul>
          )}
        </section>

        {coordenacao && (
          <Cartao titulo="Novo aviso">
            <FormularioAviso />
          </Cartao>
        )}
      </div>
    </>
  );
}
