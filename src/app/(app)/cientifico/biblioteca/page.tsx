import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { Repositorio } from "@/components/cientifico/repositorio";

export const metadata: Metadata = { title: "Biblioteca" };

export default async function Biblioteca({ searchParams }: PageProps<"/cientifico/biblioteca">) {
  const usuario = await exigirPermissao("cientifico.ver");
  const p = await searchParams;
  return (
    <>
      <CabecalhoPagina
        titulo="Biblioteca"
        descricao="Materiais de apoio e a pasta Modelos (projetos, TCLE, documentos do CEP/CONEP, relatos de caso, artigos, apresentações e outros). Preceptores e coordenação enviam; todos baixam; só a coordenação edita, e quem enviou pode apagar o próprio arquivo."
      />
      <Repositorio usuario={usuario} pastaId={typeof p.pasta === "string" ? p.pasta : undefined} base="/cientifico/biblioteca" />
    </>
  );
}
