/**
 * Ocorrências (funções puras, sem banco nem sessão).
 *
 * Residentes e preceptores relatam um ocorrido à coordenação, citando ou não uma pessoa envolvida.
 * Só quem enviou e a coordenação veem a ocorrência; a pessoa envolvida não é informada. A coordenação
 * responde uma única vez (sem réplica); quem enviou pode cancelar enquanto não houver resposta.
 * Anônima: o nome de quem enviou não aparece para ninguém; a coordenação só o identifica em situação
 * excepcional, com justificativa registrada na auditoria. Quem enviou continua acompanhando.
 */
import { extensaoDe } from "@/lib/cientifico/arquivos";

export type SituacaoOcorrencia = "OPEN" | "ANSWERED" | "CANCELLED";

export const ROTULO_SITUACAO_OCORRENCIA: Record<SituacaoOcorrencia, string> = {
  OPEN: "Aguardando resposta",
  ANSWERED: "Respondida",
  CANCELLED: "Cancelada",
};

export const LIMITES_OCORRENCIA = {
  outras: 300,
  local: { min: 2, max: 120 },
  relato: { min: 10, max: 4000 },
  resposta: { min: 5, max: 4000 },
  anexos: 3,
  anexoBytes: 10 * 1024 * 1024,
  totalBytes: 20 * 1024 * 1024,
} as const;

/** "OC-2026-014": prefixo, ano e número sequencial do ano (três dígitos no mínimo). */
export function formatarProtocolo(ano: number, numero: number): string {
  return `OC-${ano}-${String(numero).padStart(3, "0")}`;
}

export type DadosOcorrencia = {
  /** Pessoa envolvida, opcional. */
  envolvidoId: string | null;
  anonima: boolean;
  outras: string | null;
  data: string; // aaaa-mm-dd
  local: string;
  relato: string;
};

/** Valida o formulário de nova ocorrência. `hoje` em aaaa-mm-dd (fuso da residência). */
export function validarOcorrencia(
  entrada: { envolvidoId: string; outras: string; data: string; local: string; relato: string; anonima?: boolean },
  quemEnvia: string,
  hoje: string,
): { ok: DadosOcorrencia } | { erro: string } {
  const envolvidoId = entrada.envolvidoId.trim() || null;
  if (envolvidoId === quemEnvia) return { erro: "A pessoa envolvida não pode ser você." };

  if (!/^\d{4}-\d{2}-\d{2}$/.test(entrada.data)) return { erro: "Informe a data do ocorrido." };
  const d = new Date(`${entrada.data}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== entrada.data) {
    return { erro: "Informe uma data válida." };
  }
  if (entrada.data > hoje) return { erro: "A data do ocorrido não pode ser no futuro." };

  const local = entrada.local.trim();
  if (local.length < LIMITES_OCORRENCIA.local.min || local.length > LIMITES_OCORRENCIA.local.max) {
    return { erro: `Informe o local (até ${LIMITES_OCORRENCIA.local.max} caracteres).` };
  }
  const relato = entrada.relato.trim();
  if (relato.length < LIMITES_OCORRENCIA.relato.min) return { erro: "Descreva brevemente o ocorrido." };
  if (relato.length > LIMITES_OCORRENCIA.relato.max) {
    return { erro: `O relato deve ter no máximo ${LIMITES_OCORRENCIA.relato.max} caracteres.` };
  }
  const outras = entrada.outras.trim();
  if (outras.length > LIMITES_OCORRENCIA.outras) {
    return { erro: `"Outras pessoas relacionadas" deve ter no máximo ${LIMITES_OCORRENCIA.outras} caracteres.` };
  }
  return { ok: { envolvidoId, anonima: entrada.anonima === true, outras: outras || null, data: entrada.data, local, relato } };
}

/** Tipos aceitos nos anexos: PDF e imagens (PNG e JPG). */
const TIPOS_ANEXO: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

/** Confere o conteúdo pelo início do arquivo (não confia só na extensão). */
function assinaturaConfere(ext: string, inicio: Uint8Array): boolean {
  const b = (i: number) => inicio[i];
  if (ext === "pdf") return b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46; // %PDF
  if (ext === "png") return b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47;
  if (ext === "jpg" || ext === "jpeg") return b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff;
  return false;
}

/** Valida os anexos de uma ocorrência (quantidade, tamanho, tipo e conteúdo). */
export function validarAnexos(
  anexos: { nome: string; tamanho: number; inicio: Uint8Array }[],
): { ok: { nome: string; tipo: string }[] } | { erro: string } {
  if (anexos.length > LIMITES_OCORRENCIA.anexos) {
    return { erro: `Envie no máximo ${LIMITES_OCORRENCIA.anexos} anexos.` };
  }
  const total = anexos.reduce((s, a) => s + a.tamanho, 0);
  if (total > LIMITES_OCORRENCIA.totalBytes) return { erro: "Os anexos somam mais de 20 MB." };
  const ok: { nome: string; tipo: string }[] = [];
  for (const a of anexos) {
    const ext = extensaoDe(a.nome);
    const tipo = TIPOS_ANEXO[ext];
    if (!tipo) return { erro: `${a.nome}: envie PDF, PNG ou JPG.` };
    if (a.tamanho <= 0) return { erro: `${a.nome}: o arquivo está vazio.` };
    if (a.tamanho > LIMITES_OCORRENCIA.anexoBytes) return { erro: `${a.nome}: o arquivo passa de 10 MB.` };
    if (!assinaturaConfere(ext, a.inicio)) return { erro: `${a.nome}: o conteúdo não corresponde a um ${ext.toUpperCase()}.` };
    ok.push({ nome: a.nome, tipo });
  }
  return { ok };
}

/** Justificativa mínima para a coordenação identificar quem enviou uma ocorrência anônima. */
export const MIN_JUSTIFICATIVA_IDENTIFICAR = 10;

/** Quem pode ver uma ocorrência: quem enviou e a coordenação. A pessoa envolvida, não. */
export function podeVerOcorrencia(
  usuario: { id: string; coordenacao: boolean },
  ocorrencia: { reporterId: string },
): boolean {
  return usuario.coordenacao || ocorrencia.reporterId === usuario.id;
}

/**
 * Tempo de espera pela resposta: a partir de quantos dias o tempo aparece em amarelo (atenção) e em
 * vermelho (atraso). VALORES DE EXEMPLO, só visuais: ajuste aqui se a coordenação definir outros.
 */
export const DIAS_AGUARDANDO = { atencao: 7, atraso: 15 } as const;

const UM_DIA = 86_400_000;

/** Dias inteiros entre dois instantes (no calendário de São Paulo não importa: conta 24h por dia). */
export function diasDecorridos(de: Date, ate: Date): number {
  return Math.max(0, Math.floor((ate.getTime() - de.getTime()) / UM_DIA));
}

/** Tom do tempo aguardando: normal, atenção (amarelo) ou atraso (vermelho). */
export function tomAguardando(dias: number): "normal" | "atencao" | "atraso" {
  if (dias >= DIAS_AGUARDANDO.atraso) return "atraso";
  if (dias >= DIAS_AGUARDANDO.atencao) return "atencao";
  return "normal";
}

/** "hoje", "há 1 dia", "há 18 dias". */
export function textoAguardando(dias: number): string {
  return dias === 0 ? "hoje" : `há ${dias} dia${dias === 1 ? "" : "s"}`;
}

/** Tempo médio (em dias, arredondado) entre o envio e a resposta. Null sem respondidas. */
export function tempoMedioResposta(respondidas: readonly { enviada: Date; respondida: Date }[]): number | null {
  if (respondidas.length === 0) return null;
  const total = respondidas.reduce((soma, r) => soma + (r.respondida.getTime() - r.enviada.getTime()) / UM_DIA, 0);
  return Math.round(total / respondidas.length);
}
