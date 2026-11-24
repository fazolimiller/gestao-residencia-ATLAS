import { exigirPermissao } from "@/lib/auth/sessao";
import { Cartao, CabecalhoPagina } from "@/components/ui/cabecalho-pagina";

export default async function Cadastros() {
  await exigirPermissao("cadastros.gerenciar");
  return (
    <>
      <CabecalhoPagina titulo="Serviços e feriados" descricao="Locais de estágio e calendário de feriados." />
      <Cartao titulo="Em construção">Esta tela será liberada na etapa de Cadastros.</Cartao>
    </>
  );
}
