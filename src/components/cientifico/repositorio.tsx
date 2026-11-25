import Link from "next/link";
import { ChevronRight, Folder, Lock } from "lucide-react";
import type { UsuarioSessao } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { arvoreDePastas, carregarPasta } from "@/lib/cientifico/consultas";
import { paraDocumentoTela } from "@/lib/cientifico/apresentacao";
import { podeEnviarDocumento } from "@/lib/cientifico/regras";
import { EnvioDocumento, ListaDocumentos } from "./documentos";
import { AcoesDaPasta, NovaPasta } from "./pastas-ui";

type No = { id: string; name: string; parentId: string | null; locked: boolean };

function Arvore({ nos, paiId, atualId, base }: { nos: No[]; paiId: string | null; atualId: string | undefined; base: string }) {
  const filhos = nos.filter((n) => n.parentId === paiId);
  if (filhos.length === 0) return null;
  return (
    <ul className={paiId ? "ml-4 border-l border-line pl-2" : ""}>
      {filhos.map((n) => (
        <li key={n.id}>
          <Link
            href={`${base}?pasta=${n.id}`}
            aria-current={n.id === atualId ? "true" : undefined}
            className={`flex min-h-9 items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm ${
              n.id === atualId ? "bg-active font-semibold text-petrol-text" : "text-ink-secondary hover:bg-bg"
            }`}
          >
            <Folder size={16} aria-hidden="true" className="shrink-0" />
            <span className="min-w-0 break-words">{n.name}</span>
            {n.locked && <Lock size={13} aria-label="Categoria fixa" className="ml-auto shrink-0 text-ink-muted" />}
          </Link>
          <Arvore nos={nos} paiId={n.id} atualId={atualId} base={base} />
        </li>
      ))}
    </ul>
  );
}

/** Biblioteca: pastas à esquerda, conteúdo da pasta à direita. */
export async function Repositorio({
  usuario,
  pastaId,
  base,
}: {
  usuario: UsuarioSessao;
  pastaId: string | undefined;
  base: string;
}) {
  const gerencia = podeFazer(usuario.perfil, "biblioteca.gerenciar");
  const [nos, pasta] = await Promise.all([arvoreDePastas(), carregarPasta(pastaId)]);
  const contexto = { area: "LIBRARY" as const };
  const podeEnviar = podeEnviarDocumento({ perfil: usuario.perfil, contexto, papelNoProjeto: null });
  const docs = pasta.documentos.map((d) => paraDocumentoTela(d, usuario, contexto, null));

  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <nav aria-label="Pastas" className="self-start rounded-2xl border border-line bg-surface p-3 shadow-card">
        {nos.length === 0 ? (
          <p className="px-2 py-2 text-sm text-ink-muted">Nenhuma pasta criada.</p>
        ) : (
          <Arvore nos={nos} paiId={null} atualId={pasta.atual?.id} base={base} />
        )}
        {gerencia && (
          <details className="mt-3 rounded-xl border border-line">
            <summary className="flex min-h-10 items-center px-3 py-2 text-sm font-medium text-petrol-text">Nova pasta na raiz</summary>
            <div className="border-t border-line p-3">
              <NovaPasta paiId={null} rotulo="Criar pasta" />
            </div>
          </details>
        )}
      </nav>

      <div className="flex min-w-0 flex-col gap-6">
        {!pasta.atual ? (
          <section className="rounded-2xl border border-line bg-surface p-6 text-sm text-ink-secondary shadow-card">
            {gerencia ? "Crie a primeira pasta para começar." : "A coordenação ainda não criou pastas aqui."}
          </section>
        ) : (
          <>
            <section className="rounded-2xl border border-line bg-surface p-6 shadow-card">
              <nav aria-label="Caminho" className="mb-2 flex flex-wrap items-center gap-1 text-xs text-ink-muted">
                {pasta.caminho.map((c, i) => (
                  <span key={c.id} className="flex items-center gap-1">
                    {i > 0 && <ChevronRight size={12} aria-hidden="true" />}
                    <Link href={`${base}?pasta=${c.id}`} className="hover:underline">
                      {c.name}
                    </Link>
                  </span>
                ))}
              </nav>
              <h2 className="text-lg font-semibold tracking-tight text-navy">{pasta.atual.name}</h2>

              {pasta.subpastas.length > 0 && (
                <ul className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {pasta.subpastas.map((s) => (
                    <li key={s.id}>
                      <Link
                        href={`${base}?pasta=${s.id}`}
                        className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-3.5 py-2 text-sm font-medium text-navy hover:bg-bg"
                      >
                        <Folder size={16} aria-hidden="true" className="shrink-0 text-petrol" />
                        {s.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-5">
                <ListaDocumentos docs={docs} vazio="Esta pasta ainda não tem documentos." />
              </div>

              {podeEnviar && (
                <details className="mt-5 rounded-xl border border-line">
                  <summary className="flex min-h-11 items-center px-4 py-2 text-sm font-medium text-petrol-text">Enviar documento para esta pasta</summary>
                  <div className="border-t border-line p-4">
                    <EnvioDocumento pastaId={pasta.atual.id} />
                  </div>
                </details>
              )}
            </section>

            {gerencia && (
              <section className="rounded-2xl border border-line bg-surface p-6 shadow-card">
                <h3 className="text-sm font-semibold text-navy">Gerenciar pastas (coordenação)</h3>
                <div className="mt-3 grid gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-line p-4">
                    <h4 className="mb-3 text-sm font-medium text-navy">Nova subpasta dentro de “{pasta.atual.name}”</h4>
                    <NovaPasta paiId={pasta.atual.id} rotulo="Criar subpasta" />
                  </div>
                  {pasta.atual.locked ? (
                    <p className="flex items-start gap-2 rounded-xl border border-line p-4 text-sm text-ink-secondary">
                      <Lock size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                      Esta é uma pasta institucional fixa: não pode ser renomeada nem apagada. Você pode criar subpastas dentro dela.
                    </p>
                  ) : (
                    <div className="rounded-xl border border-line p-4">
                      <AcoesDaPasta pastaId={pasta.atual.id} nome={pasta.atual.name} />
                    </div>
                  )}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
