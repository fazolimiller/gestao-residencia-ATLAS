import { novaChave } from "@/lib/armazenamento";
import { TIPOS_ACEITOS, extensaoDe, nomeDeArquivoSeguro, validarArquivo, validarLink } from "@/lib/cientifico/arquivos";

export type ArquivoLido = {
  ok: true;
  storage: "FILE";
  chave: string;
  nomeArquivo: string;
  tipo: string;
  tamanho: number;
  dados: Buffer;
};

export type EntradaDeConteudo = { ok: false; erro: string } | ArquivoLido | { ok: true; storage: "LINK"; url: string };

/** Valida um arquivo enviado em formulário e lê seu conteúdo. `null` quando nenhum arquivo foi escolhido. */
export async function lerArquivo(valor: FormDataEntryValue | null): Promise<ArquivoLido | { ok: false; erro: string } | null> {
  if (!(valor instanceof File) || valor.size === 0) return null;
  const nome = nomeDeArquivoSeguro(valor.name);
  const r = validarArquivo(nome, valor.size);
  if (!r.ok) return { ok: false, erro: r.erro };
  return {
    ok: true,
    storage: "FILE",
    chave: novaChave(),
    nomeArquivo: nome,
    tipo: TIPOS_ACEITOS[extensaoDe(nome)],
    tamanho: valor.size,
    dados: Buffer.from(await valor.arrayBuffer()),
  };
}

/** Lê e valida o conteúdo enviado no formulário: um arquivo ou um link externo. */
export async function lerConteudo(dados: FormData): Promise<EntradaDeConteudo> {
  if (dados.get("modo") === "link") {
    const r = validarLink(String(dados.get("link") ?? ""));
    return r.ok ? { ok: true, storage: "LINK", url: r.url } : { ok: false, erro: r.erro };
  }
  return (await lerArquivo(dados.get("arquivo"))) ?? { ok: false, erro: "Escolha um arquivo para enviar." };
}
