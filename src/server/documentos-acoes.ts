"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPermissao, exigirUsuario } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { apagarObjetos, armazenamento, novaChave } from "@/lib/armazenamento";
import { db } from "@/lib/db";
import {
  TIPOS_ACEITOS,
  extensaoDe,
  nomeDeArquivoSeguro,
  validarArquivo,
  validarLink,
} from "@/lib/cientifico/arquivos";
import {
  NIVEL_MAXIMO_PASTAS,
  nomeDePastaValido,
  podeApagarDocumento,
  podeEditarDocumento,
  podeEnviarDocumento,
  type ContextoDocumento,
  type PapelNoProjeto,
} from "@/lib/cientifico/regras";
import { papelNoProjeto, registrarEvento } from "@/lib/cientifico/servidor";
import type { UsuarioSessao } from "@/lib/auth/sessao";

export type EstadoDocumento = { erro?: string; ok?: string };

function texto(v: FormDataEntryValue | null): string | undefined {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

function revalidarDocumentos(projetoId?: string | null) {
  if (projetoId) revalidatePath(`/cientifico/trabalhos/${projetoId}`);
  revalidatePath("/cientifico/biblioteca");
}

type EntradaDeConteudo =
  | { ok: false; erro: string }
  | {
      ok: true;
      storage: "FILE";
      chave: string;
      nomeArquivo: string;
      tipo: string;
      tamanho: number;
      dados: Buffer;
    }
  | { ok: true; storage: "LINK"; url: string };

/** Lê e valida o conteúdo enviado no formulário: um arquivo ou um link externo. */
async function lerConteudo(dados: FormData): Promise<EntradaDeConteudo> {
  const modo = dados.get("modo") === "link" ? "link" : "arquivo";
  if (modo === "link") {
    const r = validarLink(String(dados.get("link") ?? ""));
    return r.ok ? { ok: true, storage: "LINK", url: r.url } : { ok: false, erro: r.erro };
  }
  const arquivo = dados.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { ok: false, erro: "Escolha um arquivo para enviar." };
  const nome = nomeDeArquivoSeguro(arquivo.name);
  const r = validarArquivo(nome, arquivo.size);
  if (!r.ok) return { ok: false, erro: r.erro };
  return {
    ok: true,
    storage: "FILE",
    chave: novaChave(),
    nomeArquivo: nome,
    tipo: TIPOS_ACEITOS[extensaoDe(nome)],
    tamanho: arquivo.size,
    dados: Buffer.from(await arquivo.arrayBuffer()),
  };
}

function titulo(dados: FormData, padrao: string): string {
  return texto(dados.get("titulo")) ?? padrao.replace(/\.[^.]+$/, "");
}

type Pai =
  | { ok: false; erro: string }
  | { ok: true; contexto: ContextoDocumento; papel: PapelNoProjeto | null; projetoId: string | null; pastaId: string | null; producaoId: string | null };

/** Descobre onde o documento novo vai ficar (projeto, produção ou Biblioteca) e valida que o lugar existe. */
async function resolverPai(dados: FormData, usuario: UsuarioSessao): Promise<Pai> {
  const projetoId = texto(dados.get("projetoId"));
  if (projetoId) {
    const projeto = await db.project.findUnique({ where: { id: projetoId }, select: { id: true } });
    if (!projeto) return { ok: false, erro: "Trabalho não encontrado." };
    const producaoId = texto(dados.get("producaoId")) ?? null;
    if (producaoId) {
      const p = await db.projectProduction.findFirst({ where: { id: producaoId, projectId: projetoId }, select: { id: true } });
      if (!p) return { ok: false, erro: "Produção não encontrada." };
    }
    return {
      ok: true,
      contexto: { area: "PROJECT" },
      papel: await papelNoProjeto(projetoId, usuario.id),
      projetoId,
      pastaId: null,
      producaoId,
    };
  }
  const pastaId = texto(dados.get("pastaId"));
  if (!pastaId) return { ok: false, erro: "Escolha a pasta." };
  const pasta = await db.folder.findUnique({ where: { id: pastaId }, select: { id: true } });
  if (!pasta) return { ok: false, erro: "Pasta não encontrada." };
  return { ok: true, contexto: { area: "LIBRARY" }, papel: null, projetoId: null, pastaId, producaoId: null };
}

/** Envia um documento novo (arquivo ou link) para um trabalho, uma produção, a Biblioteca . */
export async function enviarDocumento(_: EstadoDocumento, dados: FormData): Promise<EstadoDocumento> {
  const usuario = await exigirUsuario();
  const pai = await resolverPai(dados, usuario);
  if (!pai.ok) return { erro: pai.erro };
  if (!podeEnviarDocumento({ perfil: usuario.perfil, contexto: pai.contexto, papelNoProjeto: pai.papel })) {
    return { erro: "Você não tem permissão para enviar documentos aqui." };
  }

  const conteudo = await lerConteudo(dados);
  if (!conteudo.ok) return { erro: conteudo.erro };

  const descricao = texto(dados.get("descricao"));
  const nomePadrao = conteudo.storage === "FILE" ? conteudo.nomeArquivo : "Link externo";
  const tituloDoc = titulo(dados, nomePadrao);

  if (conteudo.storage === "FILE") await armazenamento().guardar(conteudo.chave, conteudo.dados, conteudo.tipo);
  await db.document.create({
    data: {
      title: tituloDoc,
      description: descricao ?? null,
      folderId: pai.pastaId,
      projectId: pai.projetoId,
      productionId: pai.producaoId,
      ownerId: usuario.id,
      ...(conteudo.storage === "FILE"
        ? {
            storage: "FILE" as const,
            storageKey: conteudo.chave,
            fileName: conteudo.nomeArquivo,
            mimeType: conteudo.tipo,
            sizeBytes: conteudo.tamanho,
          }
        : { storage: "LINK" as const, url: conteudo.url }),
    },
  });
  if (pai.projetoId) await registrarEvento(pai.projetoId, `Documento enviado: ${tituloDoc}.`, usuario.id);
  revalidarDocumentos(pai.projetoId);
  return { ok: "Documento enviado." };
}

async function carregarDocumento(id: string) {
  return db.document.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      ownerId: true,
      projectId: true,
      storageKey: true,
    },
  });
}

async function contextoDoDocumento(doc: NonNullable<Awaited<ReturnType<typeof carregarDocumento>>>, usuarioId: string) {
  const contexto: ContextoDocumento = { area: doc.projectId ? "PROJECT" : "LIBRARY" };
  const papel = doc.projectId ? await papelNoProjeto(doc.projectId, usuarioId) : null;
  return { contexto, papel };
}

/** Substitui o arquivo (ou link) de um documento. Só a versão mais nova é mantida. */
export async function substituirDocumento(documentoId: string, _: EstadoDocumento, dados: FormData): Promise<EstadoDocumento> {
  const usuario = await exigirUsuario();
  const doc = await carregarDocumento(documentoId);
  if (!doc) return { erro: "Documento não encontrado." };
  const { contexto, papel } = await contextoDoDocumento(doc, usuario.id);
  if (!podeEditarDocumento({ perfil: usuario.perfil, contexto, papelNoProjeto: papel })) {
    return { erro: "Você não tem permissão para substituir este documento." };
  }

  const conteudo = await lerConteudo(dados);
  if (!conteudo.ok) return { erro: conteudo.erro };

  if (conteudo.storage === "FILE") await armazenamento().guardar(conteudo.chave, conteudo.dados, conteudo.tipo);
  await db.document.update({
    where: { id: documentoId },
    data:
      conteudo.storage === "FILE"
        ? {
            storage: "FILE",
            storageKey: conteudo.chave,
            fileName: conteudo.nomeArquivo,
            mimeType: conteudo.tipo,
            sizeBytes: conteudo.tamanho,
            url: null,
          }
        : { storage: "LINK", url: conteudo.url, storageKey: null, fileName: null, mimeType: null, sizeBytes: null },
  });
  await apagarObjetos([doc.storageKey]); // a versão anterior não é guardada
  if (doc.projectId) await registrarEvento(doc.projectId, `Documento atualizado: ${doc.title}.`, usuario.id);
  revalidarDocumentos(doc.projectId);
  return { ok: "Documento substituído." };
}

/** Edita título e descrição de um documento. */
export async function editarDocumento(documentoId: string, _: EstadoDocumento, dados: FormData): Promise<EstadoDocumento> {
  const usuario = await exigirUsuario();
  const doc = await carregarDocumento(documentoId);
  if (!doc) return { erro: "Documento não encontrado." };
  const { contexto, papel } = await contextoDoDocumento(doc, usuario.id);
  if (!podeEditarDocumento({ perfil: usuario.perfil, contexto, papelNoProjeto: papel })) {
    return { erro: "Você não tem permissão para editar este documento." };
  }
  const t = z.string().trim().min(2, "O título precisa ter ao menos 2 caracteres.").max(200, "O título pode ter até 200 caracteres.").safeParse(dados.get("titulo"));
  if (!t.success) return { erro: t.error.issues[0].message };
  await db.document.update({
    where: { id: documentoId },
    data: { title: t.data, description: texto(dados.get("descricao")) ?? null },
  });
  revalidarDocumentos(doc.projectId);
  return { ok: "Documento atualizado." };
}

/** Apaga um documento. Biblioteca: coordenação (qualquer um) ou o preceptor que enviou. Projeto: participantes. */
export async function excluirDocumento(documentoId: string): Promise<EstadoDocumento> {
  const usuario = await exigirUsuario();
  const doc = await carregarDocumento(documentoId);
  if (!doc) return { erro: "Documento não encontrado." };
  const { contexto, papel } = await contextoDoDocumento(doc, usuario.id);
  if (
    !podeApagarDocumento({ perfil: usuario.perfil, usuarioId: usuario.id, donoId: doc.ownerId, contexto, papelNoProjeto: papel })
  ) {
    return { erro: "Você só pode apagar os arquivos que você mesmo enviou." };
  }
  await db.document.delete({ where: { id: documentoId } });
  await apagarObjetos([doc.storageKey]);
  if (doc.projectId) await registrarEvento(doc.projectId, `Documento excluído: ${doc.title}.`, usuario.id);
  else {
    await registrarAuditoria({
      atorId: usuario.id,
      acao: "documento.excluido",
      entidade: "document",
      entidadeId: documentoId,
      resumo: { area: contexto.area },
    });
  }
  revalidarDocumentos(doc.projectId);
  return { ok: "Documento excluído." };
}

// ---------------------------------------------------------------------------
// Pastas da Biblioteca: só a coordenação
// ---------------------------------------------------------------------------

async function nivelDaPasta(id: string | null): Promise<number> {
  let nivel = 0;
  let atual = id;
  while (atual && nivel < 10) {
    nivel++;
    const p = await db.folder.findUnique({ where: { id: atual }, select: { parentId: true } });
    atual = p?.parentId ?? null;
  }
  return nivel;
}

export async function criarPasta(_: EstadoDocumento, dados: FormData): Promise<EstadoDocumento> {
  const ator = await exigirPermissao("biblioteca.gerenciar");
  const nome = String(dados.get("nome") ?? "").trim();
  if (!nomeDePastaValido(nome)) return { erro: "Informe um nome de pasta de até 80 caracteres, sem barras." };
  const paiId = texto(dados.get("paiId")) ?? null;

  if (paiId) {
    const pai = await db.folder.findUnique({ where: { id: paiId }, select: { id: true } });
    if (!pai) return { erro: "Pasta de destino não encontrada." };
    if ((await nivelDaPasta(paiId)) >= NIVEL_MAXIMO_PASTAS) {
      return { erro: `O limite é de ${NIVEL_MAXIMO_PASTAS} níveis de pastas.` };
    }
  }
  const existente = await db.folder.findFirst({ where: { parentId: paiId, name: nome }, select: { id: true } });
  if (existente) return { erro: "Já existe uma pasta com esse nome aqui." };

  const criada = await db.folder.create({
    data: { name: nome, parentId: paiId, createdById: ator.id },
    select: { id: true },
  });
  await registrarAuditoria({ atorId: ator.id, acao: "pasta.criada", entidade: "folder", entidadeId: criada.id });
  revalidarDocumentos();
  return { ok: "Pasta criada." };
}

export async function renomearPasta(pastaId: string, _: EstadoDocumento, dados: FormData): Promise<EstadoDocumento> {
  const ator = await exigirPermissao("biblioteca.gerenciar");
  const nome = String(dados.get("nome") ?? "").trim();
  if (!nomeDePastaValido(nome)) return { erro: "Informe um nome de pasta de até 80 caracteres, sem barras." };
  const pasta = await db.folder.findUnique({ where: { id: pastaId }, select: { locked: true, parentId: true } });
  if (!pasta) return { erro: "Pasta não encontrada." };
  if (pasta.locked) return { erro: "As pastas fixas (Modelos e suas categorias) não podem ser renomeadas." };
  const duplicada = await db.folder.findFirst({
    where: { parentId: pasta.parentId, name: nome, NOT: { id: pastaId } },
    select: { id: true },
  });
  if (duplicada) return { erro: "Já existe uma pasta com esse nome aqui." };
  await db.folder.update({ where: { id: pastaId }, data: { name: nome } });
  await registrarAuditoria({ atorId: ator.id, acao: "pasta.renomeada", entidade: "folder", entidadeId: pastaId });
  revalidarDocumentos();
  return { ok: "Pasta renomeada." };
}

/** Só pastas vazias (sem subpastas nem documentos) e que não sejam fixas. */
export async function excluirPasta(pastaId: string): Promise<EstadoDocumento> {
  const ator = await exigirPermissao("biblioteca.gerenciar");
  const pasta = await db.folder.findUnique({
    where: { id: pastaId },
    select: { locked: true, _count: { select: { children: true, documents: true } } },
  });
  if (!pasta) return { erro: "Pasta não encontrada." };
  if (pasta.locked) return { erro: "As pastas fixas (Modelos e suas categorias) não podem ser apagadas." };
  if (pasta._count.children > 0 || pasta._count.documents > 0) {
    return { erro: "Esvazie a pasta (documentos e subpastas) antes de apagá-la." };
  }
  await db.folder.delete({ where: { id: pastaId } });
  await registrarAuditoria({ atorId: ator.id, acao: "pasta.excluida", entidade: "folder", entidadeId: pastaId });
  revalidarDocumentos();
  return { ok: "Pasta excluída." };
}
