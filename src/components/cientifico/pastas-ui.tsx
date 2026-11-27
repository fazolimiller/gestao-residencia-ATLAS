"use client";

import { useRef, useState } from "react";
import { FolderPlus, MoreHorizontal } from "lucide-react";
import { criarPasta, excluirPasta, renomearPasta } from "@/server/documentos-acoes";
import { useFormulario } from "@/lib/use-formulario";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { BotaoPrimario, Campo, Erro } from "@/components/ui/campos";
import { Janela } from "@/components/ui/janela";

export function NovaPasta({ paiId, rotulo = "Nova pasta", aoCriar }: { paiId: string | null; rotulo?: string; aoCriar?: () => void }) {
  const formulario = useRef<HTMLFormElement>(null);
  const [estado, aoEnviar, pendente] = useFormulario(async (anterior, dados) => {
    const r = await criarPasta(anterior, dados);
    if (r.ok) {
      formulario.current?.reset();
      aoCriar?.();
    }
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

function Renomear({ pastaId, nome, aoSalvar }: { pastaId: string; nome: string; aoSalvar: () => void }) {
  const [estado, aoEnviar, pendente] = useFormulario(async (anterior, dados) => {
    const r = await renomearPasta(pastaId, anterior, dados);
    if (r.ok) aoSalvar();
    return r;
  });
  return (
    <form onSubmit={aoEnviar} className="flex flex-col gap-3">
      <Campo rotulo="Novo nome" id={`nome-${pastaId}`} name="nome" defaultValue={nome} required />
      <Erro mensagem={estado.erro} />
      <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Renomear"}</BotaoPrimario>
    </form>
  );
}

/** Menu "⋯ Pasta" da coordenação: nova subpasta, renomear e apagar a pasta aberta. */
export function MenuDaPasta({ pastaId, nome }: { pastaId: string; nome: string }) {
  const [janela, setJanela] = useState<"nova" | "renomear" | null>(null);
  const fechar = () => setJanela(null);
  const escolher = (e: React.MouseEvent, j: "nova" | "renomear") => {
    setJanela(j);
    (e.currentTarget.closest("details") as HTMLDetailsElement).open = false;
  };
  return (
    <>
      <details className="relative [&[open]>summary]:bg-bg">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[13px] font-medium text-navy hover:border-ink-muted/40 [&::-webkit-details-marker]:hidden">
          <MoreHorizontal size={16} aria-hidden="true" />
          Pasta
        </summary>
        <div className="absolute right-0 top-[calc(100%+4px)] z-20 flex min-w-48 flex-col items-stretch rounded-xl border border-line bg-surface p-1.5 shadow-flutuante">
          <button type="button" onClick={(e) => escolher(e, "nova")} className="rounded-lg px-2.5 py-2 text-left text-[13px] text-ink hover:bg-bg">
            Nova subpasta
          </button>
          <button type="button" onClick={(e) => escolher(e, "renomear")} className="rounded-lg px-2.5 py-2 text-left text-[13px] text-ink hover:bg-bg">
            Renomear
          </button>
          <BotaoAcao
            acao={excluirPasta.bind(null, pastaId)}
            rotulo="Apagar pasta"
            variante="menu"
            perigo
            tituloConfirmacao="Apagar a pasta?"
            confirmacao={`A pasta "${nome}" será apagada. Ela precisa estar vazia (sem documentos nem subpastas).`}
          />
        </div>
      </details>
      <Janela aberta={janela === "nova"} aoFechar={fechar} titulo={`Nova subpasta em “${nome}”`}>
        <NovaPasta paiId={pastaId} rotulo="Criar subpasta" aoCriar={fechar} />
      </Janela>
      <Janela aberta={janela === "renomear"} aoFechar={fechar} titulo={`Renomear “${nome}”`}>
        <Renomear pastaId={pastaId} nome={nome} aoSalvar={fechar} />
      </Janela>
    </>
  );
}

/** "Nova pasta na raiz", no pé da árvore (coordenação). */
export function NovaPastaRaiz() {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAberta(true)}
        className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[13px] font-medium text-petrol-text hover:bg-bg"
      >
        <FolderPlus size={16} aria-hidden="true" />
        Nova pasta na raiz
      </button>
      <Janela aberta={aberta} aoFechar={() => setAberta(false)} titulo="Nova pasta na raiz">
        <NovaPasta paiId={null} rotulo="Criar pasta" aoCriar={() => setAberta(false)} />
      </Janela>
    </>
  );
}
