"use client";

import { useFormulario } from "@/lib/use-formulario";
import { criarQuadrimestre, criarQuadrimestreDe, excluirQuadrimestre, salvarParametros } from "@/server/desempenho-acoes";
import type { ParametrosDesempenho } from "@/lib/desempenho/regras";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { BotaoPrimario, Campo, CampoSelect, Erro } from "@/components/ui/campos";

function Sucesso({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null;
  return (
    <p role="status" className="text-sm text-success">
      {mensagem}
    </p>
  );
}

export function BotaoExcluirQuadrimestre({ id, rotulo }: { id: string; rotulo: string }) {
  return (
    <BotaoAcao
      acao={excluirQuadrimestre.bind(null, id)}
      rotulo="Excluir"
      variante="discreto"
      perigo
      tituloConfirmacao="Excluir quadrimestre?"
      confirmacao={`O ${rotulo} será excluído.`}
    />
  );
}

export function BotaoCriarQuadrimestre({ ano, numero }: { ano: number; numero: number }) {
  return <BotaoAcao acao={criarQuadrimestreDe.bind(null, ano, numero)} rotulo="Cadastrar" variante="secundario" />;
}

export function FormularioQuadrimestre({
  anos,
  anoAtual,
  numeroAtual,
}: {
  anos: { valor: string; rotulo: string }[];
  anoAtual: string;
  numeroAtual: string;
}) {
  const [estado, enviar, pendente] = useFormulario(criarQuadrimestre, {});
  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <CampoSelect
        rotulo="Ano da residência"
        id="ano"
        opcoes={anos}
        defaultValue={anoAtual}
      />
      <CampoSelect
        rotulo="Quadrimestre"
        id="numero"
        defaultValue={numeroAtual}
        opcoes={[
          { valor: "1", rotulo: "1º Quadrimestre (março a junho)" },
          { valor: "2", rotulo: "2º Quadrimestre (julho a outubro)" },
          { valor: "3", rotulo: "3º Quadrimestre (novembro a fevereiro)" },
          { valor: "todos", rotulo: "Os três quadrimestres do ano" },
        ]}
      />
      <Erro mensagem={estado.erro} />
      <Sucesso mensagem={estado.ok} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Criando..." : "Criar"}</BotaoPrimario>
    </form>
  );
}

export function FormularioParametros({ iniciais }: { iniciais: ParametrosDesempenho }) {
  const [estado, enviar, pendente] = useFormulario(salvarParametros, {});
  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <div>
        <Campo
          rotulo="Nota mínima de aprovação (0 a 10)"
          id="notaMinima"
          inputMode="decimal"
          defaultValue={iniciais.notaMinima.toFixed(2).replace(".", ",")}
          aria-describedby="ajuda-nota-minima"
          required
        />
        <p id="ajuda-nota-minima" className="mt-1 text-xs text-ink-muted">
          Vale para as três dimensões, no quadrimestre e na média anual. Notas abaixo dela aparecem em vermelho.
        </p>
      </div>
      <Campo
        rotulo="Peso da avaliação de cada coordenador"
        id="pesoCoordenador"
        type="number"
        min={1}
        max={100}
        defaultValue={iniciais.pesoCoordenador}
        required
      />
      <div>
        <Campo
          rotulo="Peso da avaliação de cada preceptor"
          id="pesoPreceptor"
          type="number"
          min={1}
          max={100}
          defaultValue={iniciais.pesoPreceptor}
          aria-describedby="ajuda-pesos"
          required
        />
        <p id="ajuda-pesos" className="mt-1 text-xs text-ink-muted">
          Os pesos entram na média ponderada que gera a nota Ético-profissional.
        </p>
      </div>
      <Erro mensagem={estado.erro} />
      <Sucesso mensagem={estado.ok} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Salvar parâmetros"}</BotaoPrimario>
    </form>
  );
}
