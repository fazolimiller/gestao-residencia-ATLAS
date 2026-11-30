import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { FormularioOcorrencia } from "./formulario";

export const metadata: Metadata = { title: "Nova ocorrência" };

const ORDEM_PERFIL = { RESIDENT: 0, PRECEPTOR: 1, COORDINATOR: 2 } as const;

export default async function NovaOcorrencia() {
  const autor = await exigirPermissao("ocorrencia.enviar");
  // Só pessoas cadastradas e ativas (residentes, preceptores e coordenadores), exceto quem envia.
  const pessoas = await db.user.findMany({
    where: { active: true, id: { not: autor.id }, role: { in: ["RESIDENT", "PRECEPTOR", "COORDINATOR"] } },
    select: { id: true, name: true, role: true, residentProfile: { select: { year: true } } },
  });
  pessoas.sort(
    (a, b) => ORDEM_PERFIL[a.role as keyof typeof ORDEM_PERFIL] - ORDEM_PERFIL[b.role as keyof typeof ORDEM_PERFIL] || a.name.localeCompare(b.name, "pt-BR"),
  );

  return (
    <>
      <Link
        href="/desempenho/ocorrencias"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-navy"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Ocorrências
      </Link>
      <CabecalhoPagina
        titulo="Nova ocorrência"
        descricao="A ocorrência vai para a coordenação, que responde uma única vez. Você pode cancelá-la enquanto não houver resposta."
      />
      <div className="max-w-2xl">
        <FormularioOcorrencia
          pessoas={pessoas.map((p) => ({
            id: p.id,
            rotulo: `${p.name} (${p.residentProfile ? p.residentProfile.year : ROTULO_PERFIL[p.role]})`,
            grupo: ROTULO_PERFIL[p.role],
          }))}
        />
      </div>
    </>
  );
}
