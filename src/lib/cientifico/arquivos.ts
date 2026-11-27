/** Validação de arquivos e links do módulo Científico (funções puras). */

/** Limite de arquivo guardado no sistema; acima disso, usar link externo. */
export const TAMANHO_MAXIMO_BYTES = 20 * 1024 * 1024;

/** Extensões aceitas e o tipo de conteúdo que o sistema devolve no download. */
export const TIPOS_ACEITOS: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ppt: "application/vnd.ms-powerpoint",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
};

/** Formatos com macros: recusados. */
export const EXTENSOES_COM_MACRO = ["docm", "xlsm", "pptm", "dotm", "xltm", "potm"] as const;

export const TEXTO_ACEITOS = ".pdf, .docx, .xlsx, .pptx, .doc, .xls, .ppt, .png, .jpg";

export function extensaoDe(nome: string): string {
  const i = nome.lastIndexOf(".");
  return i < 0 ? "" : nome.slice(i + 1).toLowerCase();
}

/** Nome seguro para mostrar e para o cabeçalho de download: sem caminho nem caracteres de controle. */
export function nomeDeArquivoSeguro(nome: string): string {
  const base = nome.split(/[\\/]/).pop() ?? "arquivo";
  const limpo = base.replace(/[\u0000-\u001f"<>|:*?]/g, "_").trim();
  return (limpo || "arquivo").slice(0, 150);
}

export function validarArquivo(nome: string, tamanho: number): { ok: true } | { ok: false; erro: string } {
  const ext = extensaoDe(nome);
  if ((EXTENSOES_COM_MACRO as readonly string[]).includes(ext)) {
    return { ok: false, erro: "Arquivos com macros não são aceitos. Salve como .docx, .xlsx ou .pptx." };
  }
  if (!(ext in TIPOS_ACEITOS)) {
    return { ok: false, erro: `Formato não aceito. Envie ${TEXTO_ACEITOS}.` };
  }
  if (tamanho <= 0) return { ok: false, erro: "O arquivo está vazio." };
  if (tamanho > TAMANHO_MAXIMO_BYTES) {
    return { ok: false, erro: "O arquivo passa de 20 MB. Guarde-o em um serviço externo e envie o link." };
  }
  return { ok: true };
}

/** Só links https. */
export function validarLink(texto: string): { ok: true; url: string } | { ok: false; erro: string } {
  let url: URL;
  try {
    url = new URL(texto.trim());
  } catch {
    return { ok: false, erro: "Informe um link válido, começando com https://." };
  }
  if (url.protocol !== "https:") return { ok: false, erro: "O link precisa começar com https://." };
  return { ok: true, url: url.toString() };
}

export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export type TipoVisual = "PDF" | "DOC" | "XLS" | "PPT" | "IMG" | "LINK" | "ARQ";

/** Tipo do documento para o ícone colorido da lista (pela extensão do arquivo; link externo é LINK). */
export function tipoVisual(storage: "FILE" | "LINK", nomeArquivo: string | null): TipoVisual {
  if (storage === "LINK") return "LINK";
  const ext = nomeArquivo ? extensaoDe(nomeArquivo) : "";
  if (ext === "pdf") return "PDF";
  if (ext === "doc" || ext === "docx") return "DOC";
  if (ext === "xls" || ext === "xlsx") return "XLS";
  if (ext === "ppt" || ext === "pptx") return "PPT";
  if (ext === "png" || ext === "jpg" || ext === "jpeg") return "IMG";
  return "ARQ";
}
