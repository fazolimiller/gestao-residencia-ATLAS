"use client";

import { useFormulario } from "@/lib/use-formulario";
import { criarFeriado, excluirFeriado, importarFeriados } from "@/server/cadastros-acoes";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

export function BotaoExcluirFeriado({ id }: { id: string }) {
  return (
    <BotaoAcao
      acao={excluirFeriado.bind(null, id)}
      rotulo="Excluir"
      variante="discreto"
      perigo
      tituloConfirmacao="Excluir feriado?"
      confirmacao="O feriado deixa de contar nas escalas e nas regras de folga."
    />
  );
}

export function FormulariosFeriado({ ano }: { ano: number }) {
  const [novo, acaoNovo, pendenteNovo] = useFormulario(criarFeriado, {});
  const [importado, acaoImportar, pendenteImportar] = useFormulario(importarFeriados, {});

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={acaoImportar} className="flex flex-col gap-3">
        <p>
          Cadastra os feriados nacionais do ano escolhido que ainda não existem. Feriados estaduais e
          municipais devem ser acrescentados abaixo.
        </p>
        <Campo rotulo="Ano" id="ano" type="number" min={2020} max={2100} defaultValue={ano} required />
        <Erro mensagem={importado.erro} />
        {importado.ok && (
          <p role="status" className="text-sm text-success">
            {importado.ok}
          </p>
        )}
        <BotaoPrimario pendente={pendenteImportar}>
          {pendenteImportar ? "Importando..." : "Importar feriados nacionais"}
        </BotaoPrimario>
      </form>

      <form onSubmit={acaoNovo} className="flex flex-col gap-3 border-t border-line pt-5" key={novo.ok ?? "novo"}>
        <Campo rotulo="Data" id="data" type="date" required />
        <Campo rotulo="Nome do feriado" id="nome" type="text" maxLength={80} required />
        <Erro mensagem={novo.erro} />
        {novo.ok && (
          <p role="status" className="text-sm text-success">
            {novo.ok}
          </p>
        )}
        <BotaoPrimario pendente={pendenteNovo}>{pendenteNovo ? "Salvando..." : "Cadastrar feriado"}</BotaoPrimario>
      </form>
    </div>
  );
}
