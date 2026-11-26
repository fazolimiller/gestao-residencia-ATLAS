import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { formatarData } from "@/lib/datas";
import { versoesDoFormulario } from "@/lib/desempenho/consultas";
import { ROTULO_TIPO, tipoDoSlug } from "@/lib/desempenho/formularios";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { FormularioLikert } from "@/components/desempenho/formulario-likert";
import { EditorFormulario } from "./editor";

export const metadata: Metadata = { title: "Editar formulário" };

export default async function EditarFormulario({ params, searchParams }: PageProps<"/desempenho/formularios/[tipo]">) {
  await exigirPermissao("desempenho.gerenciar");
  const tipo = tipoDoSlug((await params).tipo);
  if (!tipo) notFound();

  const { publicadas, rascunho } = await versoesDoFormulario(tipo);
  const atual = publicadas[0] ?? null;
  const filtros = await searchParams;
  const pedida = typeof filtros.versao === "string" ? Number(filtros.versao) : null;
  const antiga = pedida !== null ? publicadas.find((v) => v.numero === pedida && v.id !== atual?.id) : undefined;

  const voltar = (
    <Link
      href="/desempenho/formularios"
      className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-navy"
    >
      <ArrowLeft size={16} aria-hidden="true" />
      Formulários
    </Link>
  );

  // Versão anterior: só leitura.
  if (antiga) {
    return (
      <>
        {voltar}
        <CabecalhoPagina
          titulo={`${ROTULO_TIPO[tipo]} · versão ${antiga.numero}`}
          descricao={`Versão anterior, publicada em ${formatarData(antiga.publicadaEm!)}. Ela não pode ser editada; continua valendo para os quadrimestres que a usaram.`}
        />
        <section className="max-w-3xl rounded-2xl border border-line bg-surface p-6 shadow-card">
          <FormularioLikert tipo={tipo} conteudo={antiga} previa />
        </section>
      </>
    );
  }

  const base = rascunho ?? atual;
  const proximoNumero = rascunho?.numero ?? (atual?.numero ?? 0) + 1;

  return (
    <>
      {voltar}
      <CabecalhoPagina
        titulo={`Editar ${ROTULO_TIPO[tipo]}`}
        descricao={
          atual
            ? `Versão ${atual.numero} em uso. As alterações ficam em rascunho e só valem depois de publicadas como versão ${proximoNumero}; os quadrimestres já abertos continuam com a versão que usavam.`
            : "Ainda não há versão publicada."
        }
      />
      <EditorFormulario
        // Reinicia o editor só quando muda a versão em uso (ao publicar); salvar o rascunho não reinicia.
        key={atual?.id ?? "sem-versao"}
        tipo={tipo}
        inicial={
          base ?? { titulo: ROTULO_TIPO[tipo], instrucoes: null, permiteComentario: true, perguntas: [] }
        }
        publicada={atual}
        temRascunho={rascunho !== null}
        proximoNumero={proximoNumero}
      />
    </>
  );
}
