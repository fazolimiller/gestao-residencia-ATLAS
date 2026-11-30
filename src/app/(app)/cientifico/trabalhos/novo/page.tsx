import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirPermissao } from "@/lib/auth/sessao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { FormularioNovoProjeto } from "@/components/cientifico/formulario-projeto";
import { pessoasParaEscolha } from "@/lib/cientifico/consultas";
import { hojeDia } from "@/lib/datas";

export const metadata: Metadata = { title: "Novo trabalho" };

export default async function NovoTrabalho() {
  const usuario = await exigirPermissao("cientifico.criar");
  // O egresso não tem "cientifico.criar"; a checagem só estreita o tipo.
  if (usuario.perfil === "GRADUATE") redirect("/?acesso=negado");
  const pessoas = await pessoasParaEscolha();

  return (
    <>
      <CabecalhoPagina
        titulo="Novo trabalho"
        descricao="Cadastre o projeto. As 11 etapas da linha do tempo são criadas junto, e você marca as que não se aplicam."
      />
      <p className="-mt-4 mb-6 text-sm">
        <Link href="/cientifico/trabalhos" className="font-medium text-petrol-text hover:underline">
          Voltar para Trabalhos
        </Link>
      </p>
      <section className="max-w-3xl rounded-2xl border border-line bg-surface p-6 shadow-card">
        <FormularioNovoProjeto
          pessoas={pessoas}
          perfil={usuario.perfil}
          hoje={hojeDia().toISOString().slice(0, 10)}
        />
      </section>
    </>
  );
}
