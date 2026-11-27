"use client";

import { useState, useTransition } from "react";
import { MoreHorizontal } from "lucide-react";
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
    <div className="flex flex-col items-end gap-1.5">
      <details className="relative [&[open]>summary]:bg-bg">
        <summary
          aria-label={`Mais ações: ${nome}`}
          className="grid h-8 w-8 cursor-pointer list-none place-items-center rounded-lg text-ink-muted hover:bg-bg [&::-webkit-details-marker]:hidden"
        >
          <MoreHorizontal size={18} aria-hidden="true" />
        </summary>
        <div className="absolute right-0 top-[calc(100%+4px)] z-20 flex min-w-48 flex-col items-stretch rounded-xl border border-line bg-surface p-1.5 text-left shadow-flutuante">
          {([
            ["senha", "Redefinir senha", false],
            ...(ehVoce ? [] : ([["ativo", ativo ? "Desativar" : "Reativar", false], ["excluir", "Excluir", true]] as const)),
          ] as const).map(([chave, rotulo, perigo]) => (
            <button
              key={chave}
              type="button"
              disabled={pendente}
              onClick={(e) => {
                setPedido(chave);
                (e.currentTarget.closest("details") as HTMLDetailsElement).open = false;
              }}
              className={`rounded-lg px-2.5 py-2 text-left text-[13px] disabled:opacity-60 ${perigo ? "text-danger hover:bg-danger/5" : "text-ink hover:bg-bg"}`}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </details>
      <div aria-live="polite">
        {resultado?.ok && <p className="text-right text-xs text-success">{resultado.ok}</p>}
        {resultado?.senhaTemporaria && (
          <p className="mt-1 rounded-lg bg-active px-2 py-1 font-mono text-sm text-navy">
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
