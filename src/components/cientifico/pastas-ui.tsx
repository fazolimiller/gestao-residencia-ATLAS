"use client";

import { useRef } from "react";
import { criarPasta, excluirPasta, renomearPasta } from "@/server/documentos-acoes";
import { useFormulario } from "@/lib/use-formulario";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";

export function NovaPasta({ paiId, rotulo = "Nova pasta" }: { paiId: string | null; rotulo?: string }) {
  const formulario = useRef<HTMLFormElement>(null);
  const [estado, aoEnviar, pendente] = useFormulario(async (anterior, dados) => {
    const r = await criarPasta(anterior, dados);
    if (r.ok) formulario.current?.reset();
    return r;
  });
  return (
    <form ref={formulario} onSubmit={aoEnviar} className="flex flex-col gap-3">
      {paiId && <input type="hidden" name="paiId" value={paiId} />}
      <Campo rotulo="Nome da pasta" id={`nome-nova-${paiId ?? "raiz"}`} name="nome" required />
      <Erro mensagem={estado.erro} />
      {estado.ok && <p role="status" className="text-sm text-success">{estado.ok}</p>}
      <BotaoPrimario pendente={pendente}>{pendente ? "Criando..." : rotulo}</BotaoPrimario>
    </form>
  );
}

/** Renomear e apagar a pasta atual (não aparece nas pastas fixas). */
export function AcoesDaPasta({ pastaId, nome }: { pastaId: string; nome: string }) {
  const [estado, aoEnviar, pendente] = useFormulario(renomearPasta.bind(null, pastaId));
  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={aoEnviar} className="flex flex-col gap-3">
        <Campo rotulo="Novo nome" id={`nome-${pastaId}`} name="nome" defaultValue={nome} required />
        <Erro mensagem={estado.erro} />
        {estado.ok && <p role="status" className="text-sm text-success">{estado.ok}</p>}
        <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Renomear"}</BotaoPrimario>
      </form>
      <div className="border-t border-line pt-3">
        <BotaoAcao
          acao={excluirPasta.bind(null, pastaId)}
          rotulo="Apagar pasta"
          variante="discreto"
          perigo
          tituloConfirmacao="Apagar a pasta?"
          confirmacao={`A pasta "${nome}" será apagada. Ela precisa estar vazia (sem documentos nem subpastas).`}
        />
      </div>
    </div>
  );
}
