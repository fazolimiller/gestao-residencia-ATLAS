"use client";

import { startTransition, useActionState, type FormEvent } from "react";

type Estado = { erro?: string; ok?: string; senhaTemporaria?: string };

/**
 * Como `useActionState`, mas sem o reset automático que o React 19 faz no formulário
 * depois da ação. Assim, se houver erro, a pessoa não perde o que digitou.
 * Quem quiser limpar o formulário após sucesso troca a `key` do <form>.
 */
export function useFormulario(
  acao: (anterior: Estado, dados: FormData) => Promise<Estado>,
  inicial: Estado = {},
) {
  const [estado, executar, pendente] = useActionState(acao, inicial);

  function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    // Inclui o botão que enviou (ex.: "Salvar e ir para o próximo" manda `seguir=proximo`).
    const dados = new FormData(evento.currentTarget, (evento.nativeEvent as SubmitEvent).submitter);
    startTransition(() => executar(dados));
  }

  return [estado, aoEnviar, pendente] as const;
}
