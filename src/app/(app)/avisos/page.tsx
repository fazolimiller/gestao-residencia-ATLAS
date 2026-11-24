import { Cartao, CabecalhoPagina } from "@/components/ui/cabecalho-pagina";

export default function Avisos() {
  return (
    <>
      <CabecalhoPagina titulo="Avisos" descricao="Comunicados da coordenação, provas e obrigações." />
      <Cartao titulo="Em construção">Este módulo será liberado na etapa de Avisos.</Cartao>
    </>
  );
}
