"use client";

import { useState, useTransition } from "react";
import { DialogoConfirmacao } from "@/components/ui/dialogo-confirmacao";
import {
  alternarAtivo,
  excluirUsuario,
  redefinirSenha,
  type EstadoUsuario,
} from "@/server/usuarios-acoes";

type Pedido = "senha" | "ativo" | "excluir";

export function AcoesUsuario({
  usuarioId,
  ativo,
  ehVoce,
  nome,
}: {
  usuarioId: string;
  ativo: boolean;
  ehVoce: boolean;
  nome: string;
}) {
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
      mensagem: `Esta ação não pode ser desfeita. A conta de ${nome} e tudo ligado a ela (estágios, plantões, escalas diárias e folgas) serão apagados. Para só bloquear o acesso e manter o histórico, use Desativar.`,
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

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pendente}
          onClick={() => setPedido("senha")}
          className="rounded-md border border-navy px-3 py-1.5 text-xs font-medium text-navy hover:bg-bg disabled:opacity-60"
        >
          Redefinir senha
        </button>
        {!ehVoce && (
          <>
            <button
              type="button"
              disabled={pendente}
              onClick={() => setPedido("ativo")}
              className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-bg disabled:opacity-60"
            >
              {ativo ? "Desativar" : "Reativar"}
            </button>
            <button
              type="button"
              disabled={pendente}
              onClick={() => setPedido("excluir")}
              className="rounded-md border border-danger/40 px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger/5 disabled:opacity-60"
            >
              Excluir
            </button>
          </>
        )}
      </div>
      <div aria-live="polite">
        {resultado?.ok && <p className="text-xs text-success">{resultado.ok}</p>}
        {resultado?.senhaTemporaria && (
          <p className="mt-1 rounded-md bg-active px-2 py-1 font-mono text-sm text-navy">
            {resultado.senhaTemporaria}
          </p>
        )}
      </div>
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
