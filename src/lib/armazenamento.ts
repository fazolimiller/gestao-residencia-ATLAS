import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

/**
 * Armazenamento de arquivos do Científico.
 * - `STORAGE_DRIVER=local` (padrão em desenvolvimento e nos testes): grava em disco, na pasta `STORAGE_LOCAL_DIR`.
 * - `STORAGE_DRIVER=s3`: armazenamento de objetos compatível com S3 (Cloudflare R2, Backblaze B2, MinIO...).
 *   Variáveis: STORAGE_S3_ENDPOINT, STORAGE_S3_BUCKET, STORAGE_S3_ACCESS_KEY_ID, STORAGE_S3_SECRET_ACCESS_KEY
 *   e, opcionalmente, STORAGE_S3_REGION (padrão "auto").
 * Em produção o driver precisa ser escolhido explicitamente.
 *
 * Os objetos nunca são públicos: o download passa pelo servidor, que confere a sessão e a permissão.
 */
export interface Armazenamento {
  guardar(chave: string, dados: Buffer, tipo: string): Promise<void>;
  ler(chave: string): Promise<Buffer>;
  apagar(chave: string): Promise<void>;
}

/** Chave aleatória, sem o nome do arquivo (o nome original fica no banco). */
export function novaChave(prefixo = "documentos"): string {
  return `${prefixo}/${randomUUID()}`;
}

function criarLocal(): Armazenamento {
  const raiz = path.resolve(process.env.STORAGE_LOCAL_DIR || "armazenamento");
  const caminho = (chave: string) => path.join(raiz, chave);
  return {
    async guardar(chave, dados) {
      const destino = caminho(chave);
      await mkdir(path.dirname(destino), { recursive: true });
      await writeFile(destino, dados);
    },
    ler: (chave) => readFile(caminho(chave)),
    async apagar(chave) {
      await rm(caminho(chave), { force: true });
    },
  };
}

function exigirEnv(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Defina ${nome} para usar o armazenamento S3.`);
  return valor;
}

function criarS3(): Armazenamento {
  const bucket = exigirEnv("STORAGE_S3_BUCKET");
  const cliente = new S3Client({
    endpoint: exigirEnv("STORAGE_S3_ENDPOINT"),
    region: process.env.STORAGE_S3_REGION || "auto",
    forcePathStyle: true,
    credentials: {
      accessKeyId: exigirEnv("STORAGE_S3_ACCESS_KEY_ID"),
      secretAccessKey: exigirEnv("STORAGE_S3_SECRET_ACCESS_KEY"),
    },
  });
  return {
    async guardar(chave, dados, tipo) {
      await cliente.send(new PutObjectCommand({ Bucket: bucket, Key: chave, Body: dados, ContentType: tipo }));
    },
    async ler(chave) {
      const r = await cliente.send(new GetObjectCommand({ Bucket: bucket, Key: chave }));
      if (!r.Body) throw new Error("Arquivo não encontrado no armazenamento.");
      return Buffer.from(await r.Body.transformToByteArray());
    },
    async apagar(chave) {
      await cliente.send(new DeleteObjectCommand({ Bucket: bucket, Key: chave }));
    },
  };
}

let instancia: Armazenamento | undefined;

export function armazenamento(): Armazenamento {
  if (instancia) return instancia;
  const driver = process.env.STORAGE_DRIVER ?? (process.env.NODE_ENV === "production" ? "" : "local");
  if (driver === "s3") instancia = criarS3();
  else if (driver === "local") instancia = criarLocal();
  else throw new Error('Defina STORAGE_DRIVER como "s3" ou "local" para guardar arquivos.');
  return instancia;
}

export async function apagarObjetos(chaves: readonly (string | null)[]): Promise<void> {
  await Promise.all(chaves.filter((c): c is string => !!c).map((c) => armazenamento().apagar(c)));
}
