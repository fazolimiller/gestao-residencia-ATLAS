import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { listarResidentes } from "@/lib/escala/consultas";
import { podeFazer } from "@/lib/rbac/permissoes";
import { minutosParaHora, podeEditarRegistro } from "@/lib/desempenho/faltas";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { BASE_FALTAS } from "@/components/desempenho/faltas";
import { FormularioRegistro } from "../../formulario";

export const metadata: Metadata = { title: "Editar registro" };

export default async function EditarRegistro({ params }: PageProps<"/desempenho/faltas-atrasos/[id]/editar">) {
  const { id } = await params;
  const usuario = await exigirPermissao("faltas.registrar");
  const coordenacao = podeFazer(usuario.perfil, "faltas.apreciar");
  const registro = await db.attendanceRecord.findUnique({ where: { id } });
  // Quem não pode editar não descobre se o registro existe.
  if (!registro || !podeEditarRegistro({ id: usuario.id, coordenacao }, registro)) notFound();

  const aceito = registro.status === "ACCEPTED";
  const residentes = (await listarResidentes()).filter((r) => r.ano !== "E");
  const voltar = aceito ? `${BASE_FALTAS}/residente/${registro.residentId}` : coordenacao ? `${BASE_FALTAS}/apreciacao` : `${BASE_FALTAS}/registros`;

  return (
    <>
      <Link href={voltar} className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-navy">
        <ArrowLeft size={16} aria-hidden="true" />
        Voltar
      </Link>
      <CabecalhoPagina
        titulo="Editar registro"
        descricao={
          aceito
            ? "Registro já aceito: a alteração exige motivo e fica na auditoria."
            : "Registro aguardando a apreciação da coordenação."
        }
      />
      <div className="max-w-2xl">
        <FormularioRegistro
          idEdicao={id}
          residentes={residentes}
          pedirJustificativa={aceito}
          pedirMotivo={aceito}
          inicial={{
            residenteId: registro.residentId,
            tipo: registro.kind,
            data: registro.occurredOn.toISOString().slice(0, 10),
            previsto: registro.expectedMinute === null ? "" : minutosParaHora(registro.expectedMinute),
            chegada: registro.arrivalMinute === null ? "" : minutosParaHora(registro.arrivalMinute),
            comentario: registro.comment ?? "",
            justificada: registro.justified === null ? "" : registro.justified ? "sim" : "nao",
          }}
        />
      </div>
    </>
  );
}
