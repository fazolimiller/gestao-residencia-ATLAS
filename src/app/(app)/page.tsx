import { Cartao, CabecalhoPagina } from "@/components/ui/cabecalho-pagina";

export default function Inicio() {
  return (
    <>
      <CabecalhoPagina
        titulo="Início"
        descricao="Resumo dos seus plantões, folgas e avisos."
      />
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
