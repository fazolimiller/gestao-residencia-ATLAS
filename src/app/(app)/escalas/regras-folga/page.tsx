import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { recalcularFolgas } from "@/server/escala-acoes";
import { EditorRegras, type CelulaRegra } from "./editor-regras";

export const metadata: Metadata = { title: "Regras de folga" };

export default async function RegrasFolga() {
  await exigirPermissao("configuracoes.gerenciar");
  const regras = await db.leaveRule.findMany();

  const iniciais: CelulaRegra[] = regras.map((r) => ({
    ano: r.year,
    tipoDia: r.dayType,
    dias: r.offsetDays,
    ativa: r.active,
    exemplo: r.isExample,
  }));

  return (
    <>
      <CabecalhoPagina
        titulo="Regras de folga"
        descricao="Quantos dias depois de um plantão o residente folga. Ao atribuir um plantão, a folga planejada é criada por estas regras."
      />
      <div className="flex max-w-4xl flex-col gap-6">
        <Cartao titulo="Regras por ano de residência">
          <EditorRegras iniciais={iniciais} />
        </Cartao>
        <Cartao titulo="Aplicar aos plantões já atribuídos">
          <p className="mb-3">
            Depois de mudar as regras, recalcule as folgas planejadas dos plantões de hoje em diante. Folgas que caem em
            férias do residente não são criadas.
          </p>
          <BotaoAcao
            acao={recalcularFolgas}
            rotulo="Recalcular folgas"
            variante="primario"
            mostrarSucesso
            confirmacao="Recalcular as folgas planejadas de todos os plantões de hoje em diante?"
          />
        </Cartao>
      </div>
    </>
  );
}
