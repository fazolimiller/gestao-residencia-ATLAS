import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Folder, Lock, Search, Star } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { dadosDaBiblioteca } from "@/lib/cientifico/consultas";
import { paraDocumentoTela } from "@/lib/cientifico/apresentacao";
import { podeEnviarDocumento } from "@/lib/cientifico/regras";
import { formatarData } from "@/lib/datas";
import { ArvorePastas } from "@/components/cientifico/arvore-pastas";
import { EnvioNaPasta } from "@/components/cientifico/envio-biblioteca";
import { MenuDaPasta, NovaPastaRaiz } from "@/components/cientifico/pastas-ui";
import { TabelaDocumentos } from "@/components/cientifico/tabela-documentos";

export const metadata: Metadata = { title: "Biblioteca" };

const BASE = "/cientifico/biblioteca";

/**
 * Biblioteca como explorador de arquivos: árvore de pastas (com a quantidade de arquivos) à esquerda e a
 * pasta aberta à direita (subpastas em cartões, documentos em tabela). Busca em toda a Biblioteca.
 * Todos veem e baixam; preceptores e coordenação enviam; a coordenação gerencia as pastas.
 */
export default async function Biblioteca({ searchParams }: PageProps<"/cientifico/biblioteca">) {
  const usuario = await exigirPermissao("cientifico.ver");
  const p = await searchParams;
  const busca = typeof p.q === "string" ? p.q.slice(0, 100) : "";
  const gerencia = podeFazer(usuario.perfil, "biblioteca.gerenciar");
  const contexto = { area: "LIBRARY" as const };
  const podeEnviar = podeEnviarDocumento({ perfil: usuario.perfil, contexto, papelNoProjeto: null });

  const dados = await dadosDaBiblioteca(typeof p.pasta === "string" ? p.pasta : undefined, busca);
  const { pasta } = dados;
  const tela = (d: Parameters<typeof paraDocumentoTela>[0]) => paraDocumentoTela(d, usuario, contexto, null);
  const docs = pasta.documentos.map(tela);
  const recentes = dados.recentes.map((r) => tela(r.doc));
  const locaisRecentes = Object.fromEntries(dados.recentes.map((r) => [r.doc.id, r.local]));
  const resultados = dados.resultados?.map((r) => tela(r.doc)) ?? null;
  const locaisBusca = Object.fromEntries((dados.resultados ?? []).map((r) => [r.doc.id, r.local]));

  return (
    <>
      <CabecalhoPagina
        titulo="Biblioteca"
        descricao="Materiais de apoio e modelos da residência."
        acoes={
          <>
            <form action={BASE} role="search" className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3">
              <Search size={16} className="text-ink-muted" aria-hidden="true" />
              <label htmlFor="busca-biblioteca" className="sr-only">Buscar em toda a Biblioteca</label>
              <input
                id="busca-biblioteca"
                name="q"
                type="search"
                defaultValue={busca}
                placeholder="Buscar em toda a Biblioteca"
                className="w-56 bg-transparent py-2 text-sm text-ink outline-none placeholder:text-ink-muted"
              />
            </form>
            {podeEnviar && pasta.atual && !resultados && <EnvioNaPasta pastaId={pasta.atual.id} nomePasta={pasta.atual.name} variante="botao" />}
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <nav aria-label="Pastas" className="p-3">
            {dados.nos.length === 0 ? (
              <p className="px-2 py-2 text-sm text-ink-muted">Nenhuma pasta criada.</p>
            ) : (
              <ArvorePastas nos={dados.nos} atualId={resultados ? undefined : pasta.atual?.id} base={BASE} />
            )}
            {gerencia && (
              <div className="mt-2 border-t border-line pt-2">
                <NovaPastaRaiz />
              </div>
            )}
          </nav>
          <p className="flex gap-2 border-t border-line px-4 py-3 text-xs leading-relaxed text-ink-secondary">
            <Lock size={14} className="mt-0.5 shrink-0 text-petrol-text" aria-hidden="true" />
            Todos baixam. Preceptores e coordenação enviam. Quem enviou pode apagar o próprio arquivo.
          </p>
        </aside>

        <section className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          {resultados ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-navy">Resultados da busca</h2>
                  <p className="text-[13px] text-ink-muted">
                    {resultados.length} resultado{resultados.length === 1 ? "" : "s"} para “{busca}” em toda a Biblioteca
                  </p>
                </div>
                <Link href={BASE} className="text-[13px] font-medium text-petrol-text hover:underline">
                  Limpar busca
                </Link>
              </div>
              <TabelaDocumentos docs={resultados} locais={locaisBusca} vazio="Nenhum documento encontrado com esse termo." />
            </>
          ) : !pasta.atual ? (
            <p className="p-6 text-sm text-ink-secondary">{gerencia ? "Crie a primeira pasta para começar." : "A coordenação ainda não criou pastas aqui."}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
                <div className="min-w-0">
                  <nav aria-label="Caminho" className="flex flex-wrap items-center gap-1 text-xs text-ink-muted">
                    <span>Biblioteca</span>
                    {pasta.caminho.map((c) => (
                      <span key={c.id} className="flex items-center gap-1">
                        <ChevronRight size={12} aria-hidden="true" />
                        <Link href={`${BASE}?pasta=${c.id}`} className="hover:underline">
                          {c.name}
                        </Link>
                      </span>
                    ))}
                  </nav>
                  <h2 className="mt-0.5 flex items-center gap-2 text-lg font-semibold tracking-tight text-navy">
                    {pasta.atual.id === "pasta-modelos" && <Star size={18} className="text-petrol" aria-hidden="true" />}
                    {pasta.atual.name}
                  </h2>
                  <p className="text-[13px] text-ink-muted">
                    {dados.subpastas.length > 0 && `${dados.subpastas.length} subpasta${dados.subpastas.length === 1 ? "" : "s"} · `}
                    {dados.totalNaPasta} arquivo{dados.totalNaPasta === 1 ? "" : "s"}
                    {dados.ultimaAtualizacao && ` · atualizada em ${formatarData(dados.ultimaAtualizacao)}`}
                  </p>
                </div>
                {gerencia && <MenuDaPasta pastaId={pasta.atual.id} nome={pasta.atual.name} />}
              </div>

              {dados.subpastas.length > 0 && (
                <ul className="grid gap-2.5 border-b border-line p-5 sm:grid-cols-2 xl:grid-cols-3">
                  {dados.subpastas.map((s) => (
                    <li key={s.id}>
                      <Link
                        href={`${BASE}?pasta=${s.id}`}
                        className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 hover:border-petrol"
                      >
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-active text-petrol-text" aria-hidden="true">
                          <Folder size={18} />
                        </span>
                        <span className="min-w-0">
                          <span className="block break-words text-[13px] font-semibold text-navy">{s.name}</span>
                          <span className="block text-xs text-ink-muted">
                            {s.total === 0 ? "vazia" : `${s.total} arquivo${s.total === 1 ? "" : "s"}`}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              {docs.length === 0 && recentes.length > 0 ? (
                <>
                  <h3 className="px-5 pt-4 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Mais recentes nas subpastas</h3>
                  <TabelaDocumentos docs={recentes} locais={locaisRecentes} />
                </>
              ) : (
                <TabelaDocumentos docs={docs} vazio={dados.subpastas.length > 0 ? "Nenhum arquivo direto nesta pasta; abra uma subpasta." : "Esta pasta ainda não tem documentos."} />
              )}

              {podeEnviar && <EnvioNaPasta pastaId={pasta.atual.id} nomePasta={pasta.atual.name} variante="area" />}
            </>
          )}
        </section>
      </div>
    </>
  );
}
