import { Cartao, CabecalhoPagina } from "@/components/ui/cabecalho-pagina";

export default async function Inicio({ searchParams }: PageProps<"/">) {
  const { acesso } = await searchParams;

  return (
    <>
      <CabecalhoPagina
        titulo="Início"
        descricao="Resumo dos seus plantões, folgas e avisos."
      />
      {acesso === "negado" && (
        <p
          role="alert"
          className="mb-4 rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-sm text-warning"
        >
          Seu perfil não tem acesso à página solicitada.
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Cartao titulo="Próximos plantões">
          Nenhum plantão escalado por enquanto.
        </Cartao>
        <Cartao titulo="Folgas pendentes">
          Nenhuma folga aguardando decisão.
        </Cartao>
        <Cartao titulo="Avisos não lidos">
          Você não tem avisos novos.
        </Cartao>
      </div>
    </>
  );
}
