"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DialogoConfirmacao } from "@/components/ui/dialogo-confirmacao";
import { Janela } from "@/components/ui/janela";
import {
  alterarAnoResidente,
  alternarAtivo,
  excluirUsuario,
  redefinirSenha,
  type EstadoUsuario,
} from "@/server/usuarios-acoes";
import { ItemMenu, MenuAcoes } from "@/components/ui/menu-acoes";

type Pedido = "senha" | "ativo" | "excluir";

export type SituacaoResidente = "R1" | "R2" | "R3" | "EGRESSO";

const OPCOES_SITUACAO: { v: SituacaoResidente; rotulo: string; texto: string }[] = [
  { v: "R1", rotulo: "R1", texto: "Primeiro ano." },
  { v: "R2", rotulo: "R2", texto: "Segundo ano." },
  { v: "R3", rotulo: "R3", texto: "Terceiro ano." },
  {
    v: "EGRESSO",
    rotulo: "Egresso (concluiu a residência)",
    texto: "Sai das escalas e das listas de residentes. Continua entrando, só para consultar o próprio histórico.",
  },
];

export function AcoesUsuario({
  usuarioId,
  ativo,
  ehVoce,
  nome,
  situacao,
}: {
  usuarioId: string;
  ativo: boolean;
  ehVoce: boolean;
  nome: string;
  /** Só para residentes e egressos: habilita "Alterar ano". */
  situacao?: SituacaoResidente;
}) {
  const router = useRouter();
  const [alterandoAno, setAlterandoAno] = useState(false);
  const [escolhida, setEscolhida] = useState<SituacaoResidente | undefined>(situacao);
  const [erroAno, setErroAno] = useState<string | undefined>();
  const [resultado, setResultado] = useState<EstadoUsuario | null>(null);
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [erroDialogo, setErroDialogo] = useState<string | undefined>();
  const [pendente, iniciar] = useTransition();

  const textos: Record<Pedido, { titulo: string; mensagem: string; rotulo: string; perigo: boolean }> = {
    senha: {
      titulo: "Redefinir senha?",
      mensagem: `${nome} será desconectado(a) e precisará trocar a senha no próximo acesso. Uma nova senha temporária será exibida.`,
      rotulo: "Redefinir senha",
      perigo: false,
    },
    ativo: {
      titulo: ativo ? "Desativar conta?" : "Reativar conta?",
      mensagem: ativo
        ? `${nome} perde o acesso imediatamente, mas o histórico de escalas é mantido.`
        : `${nome} volta a poder entrar no sistema.`,
      rotulo: ativo ? "Desativar" : "Reativar",
      perigo: false,
    },
    excluir: {
      titulo: "Excluir conta permanentemente?",
      mensagem: `Esta ação não pode ser desfeita. A conta de ${nome} e tudo ligado a ela (estágios, plantões, escalas diárias e folgas) serão apagados. Contas ligadas a trabalhos, documentos ou ocorrências não podem ser excluídas. Para só bloquear o acesso e manter o histórico, use Desativar.`,
      rotulo: "Excluir conta",
      perigo: true,
    },
  };

  function confirmar() {
    if (!pedido) return;
    const acao = { senha: redefinirSenha, ativo: alternarAtivo, excluir: excluirUsuario }[pedido];
    iniciar(async () => {
      const r = await acao(usuarioId);
      if (r.erro) {
        setErroDialogo(r.erro);
        return;
      }
      setErroDialogo(undefined);
      setResultado(r);
      setPedido(null);
    });
  }

  function salvarAno() {
    if (!escolhida) return;
    iniciar(async () => {
      const r = await alterarAnoResidente(usuarioId, escolhida);
      if (r.erro) {
        setErroAno(r.erro);
        return;
      }
      setErroAno(undefined);
      setResultado(r);
      setAlterandoAno(false);
    });
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <MenuAcoes rotulo={`Mais ações: ${nome}`}>
        <ItemMenu aoEscolher={() => router.push(`/admin/usuarios/${usuarioId}`)}>Ver perfil</ItemMenu>
        {situacao && (
          <ItemMenu
            aoEscolher={() => {
              setEscolhida(situacao);
              setErroAno(undefined);
              setAlterandoAno(true);
            }}
            disabled={pendente}
          >
            Alterar ano
          </ItemMenu>
        )}
        <ItemMenu aoEscolher={() => setPedido("senha")} disabled={pendente}>
          Redefinir senha
        </ItemMenu>
        {!ehVoce && (
          <>
            <ItemMenu aoEscolher={() => setPedido("ativo")} disabled={pendente}>
              {ativo ? "Desativar" : "Reativar"}
            </ItemMenu>
            <ItemMenu aoEscolher={() => setPedido("excluir")} disabled={pendente} perigo>
              Excluir
            </ItemMenu>
          </>
        )}
      </MenuAcoes>
      <div aria-live="polite">
        {resultado?.ok && <p className="text-right text-xs text-success">{resultado.ok}</p>}
        {resultado?.senhaTemporaria && (
          <p className="mt-1 rounded-lg bg-active px-2 py-1 font-mono text-sm text-navy">
            {resultado.senhaTemporaria}
          </p>
        )}
      </div>
      <Janela aberta={alterandoAno} aoFechar={() => setAlterandoAno(false)} titulo="Alterar ano">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            salvarAno();
          }}
          className="space-y-4"
        >
          <p className="text-sm text-ink-secondary">
            Em 01/03 o Atlas passa todos de ano sozinho. Use aqui as exceções (quem repete o ano, licença que prorroga a
            residência) ou para concluir a residência de {nome}.
          </p>
          <fieldset>
            <legend className="block text-sm font-medium text-navy">Situação de {nome}</legend>
            <div className="mt-1.5 flex flex-col gap-2">
              {OPCOES_SITUACAO.map((o) => (
                <label
                  key={o.v}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 has-[:checked]:border-navy has-[:checked]:bg-active"
                >
                  <input
                    type="radio"
                    name="situacao"
                    value={o.v}
                    checked={escolhida === o.v}
                    onChange={() => setEscolhida(o.v)}
                    className="mt-1 h-4 w-4"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-navy">
                      {o.rotulo}
                      {o.v === situacao && <span className="ml-1.5 text-xs font-normal text-ink-muted">(atual)</span>}
                    </span>
                    <span className="block text-xs leading-relaxed text-ink-secondary">{o.texto}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {erroAno && (
            <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
              {erroAno}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAlterandoAno(false)}
              className="rounded-xl border border-line px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-bg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={pendente || escolhida === situacao}
              className="rounded-xl bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
            >
              Salvar
            </button>
          </div>
        </form>
      </Janela>
      <DialogoConfirmacao
        aberto={pedido !== null}
        titulo={pedido ? textos[pedido].titulo : ""}
        mensagem={pedido ? textos[pedido].mensagem : ""}
        confirmarRotulo={pedido ? textos[pedido].rotulo : "Confirmar"}
        perigo={pedido ? textos[pedido].perigo : false}
        pendente={pendente}
        erro={erroDialogo}
        aoConfirmar={confirmar}
        aoCancelar={() => {
          setPedido(null);
          setErroDialogo(undefined);
        }}
      />
    </div>
  );
}
