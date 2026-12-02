import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { listarResidentes } from "@/lib/escala/consultas";
import { podeFazer } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { BASE_FALTAS } from "@/components/desempenho/faltas";
import { FormularioRegistro } from "../formulario";

export const metadata: Metadata = { title: "Registrar falta ou atraso" };

export default async function NovoRegistro() {
  const usuario = await exigirPermissao("faltas.registrar");
  const coordenacao = podeFazer(usuario.perfil, "faltas.apreciar");
  const residentes = (await listarResidentes()).filter((r) => r.ano !== "E");

  return (
    <>
      <Link href={BASE_FALTAS} className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-navy">
        <ArrowLeft size={16} aria-hidden="true" />
        Faltas e Atrasos
      </Link>
      <CabecalhoPagina
        titulo="Registrar falta ou atraso"
        descricao={
          coordenacao
            ? "O registro da coordenação já entra aceito. Só os injustificados entram na contagem do quadro."
            : "O registro vai para a apreciação da coordenação antes de entrar no quadro."
        }
      />
      <div className="max-w-2xl">
        {residentes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-ink-muted">
            Nenhum residente ativo cadastrado.
          </p>
        ) : (
          <FormularioRegistro residentes={residentes} pedirJustificativa={coordenacao} />
        )}
      </div>
    </>
  );
}
