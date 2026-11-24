"use client";

import { useFormulario } from "@/lib/use-formulario";
import { concluirPrimeiroAcesso } from "@/server/auth-acoes";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

export function FormularioPrimeiroAcesso({
  exigeSenha,
  termo,
}: {
  exigeSenha: boolean;
  termo: string[];
}) {
  const [estado, acao, pendente] = useFormulario(concluirPrimeiroAcesso, {});
  return (
    <form onSubmit={acao} className="flex flex-col gap-4">
      {exigeSenha && (
        <>
          <Campo rotulo="Senha temporária" id="senhaAtual" type="password" autoComplete="current-password" required />
          <Campo rotulo="Nova senha (mínimo de 10 caracteres)" id="novaSenha" type="password" autoComplete="new-password" minLength={10} required />
          <Campo rotulo="Confirme a nova senha" id="confirmacao" type="password" autoComplete="new-password" minLength={10} required />
        </>
      )}
      <div
        tabIndex={0}
        role="region"
        aria-label="Texto do termo de uso e privacidade"
        className="max-h-52 overflow-y-auto rounded-md border border-line bg-bg p-3 text-sm text-ink-secondary"
      >
        {termo.map((p) => (
          <p key={p} className="mb-2 last:mb-0">
            {p}
          </p>
        ))}
      </div>
      <label className="flex items-start gap-2 text-sm text-ink">
        <input type="checkbox" name="aceite" required className="mt-1 h-4 w-4" />
        <span>Li e aceito o termo de uso e privacidade.</span>
      </label>
      <Erro mensagem={estado.erro} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Concluir e entrar"}</BotaoPrimario>
    </form>
  );
}
