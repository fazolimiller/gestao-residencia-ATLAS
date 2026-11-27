import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { EnvioDocumento, ListaDocumentos } from "@/components/cientifico/documentos";
import { FormularioEditarProjeto, FormularioEquipe } from "@/components/cientifico/formulario-projeto";
import {
  FormularioCep,
  FormularioComentario,
  PainelProducoes,
  ROTULO_RESULTADO_CEP,
  type ProducaoTela,
} from "@/components/cientifico/formularios-projeto";
import { LinhaDoTempo, type PassoTela } from "@/components/cientifico/linha-do-tempo";
import { carregarProjeto, pessoasParaEscolha } from "@/lib/cientifico/consultas";
import { diaBr, diaIsoOuVazio as diaIso, paraDocumentoTela } from "@/lib/cientifico/apresentacao";
import {
  ETAPAS,
  ROTULO_ETAPA,
  ROTULO_SITUACAO,
  ROTULO_TIPO_ESTUDO,
  etapaAtrasada,
  podeEditarProjeto,
  podeConduzirEtapas,
  podeGerenciarEquipe,
  prazoRelativo,
  projetoAtrasado,
  type TipoEstudo,
} from "@/lib/cientifico/regras";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { formatarData, hojeDia } from "@/lib/datas";
import { podeFazer } from "@/lib/rbac/permissoes";
import { excluirProjeto } from "@/server/cientifico-acoes";

export const metadata: Metadata = { title: "Trabalho científico" };

const COR_CEP = {
  SUBMITTED: "bg-warning/10 text-warning",
  PENDING_ISSUES: "bg-warning/10 text-warning",
  APPROVED: "bg-success/10 text-success",
  REJECTED: "bg-danger/10 text-danger",
} as const;

function Secao({ titulo, children, acao }: { titulo: string; children: React.ReactNode; acao?: React.ReactNode }) {
  const id = `secao-${titulo.normalize("NFD").replace(/[^\w]+/g, "-").toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-line bg-surface p-6 shadow-card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-base font-semibold tracking-tight text-navy">{titulo}</h2>
        {acao}
      </div>
      <div className="text-sm leading-relaxed text-ink-secondary">{children}</div>
    </section>
  );
}

function Recolhivel({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <details className="group mt-4 rounded-xl border border-line">
      <summary className="flex min-h-11 items-center px-4 py-2 text-sm font-medium text-petrol-text">{rotulo}</summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}

export default async function PaginaDoTrabalho({ params }: PageProps<"/cientifico/trabalhos/[id]">) {
  const usuario = await exigirPermissao("cientifico.ver");
  const { id } = await params;
  const projeto = await carregarProjeto(id);
  if (!projeto) notFound();

  const hoje = hojeDia();
  const papel = projeto.members.find((m) => m.userId === usuario.id)?.role ?? null;
  const podeEditar = podeEditarProjeto(usuario.perfil, papel);
  const podeEquipe = podeGerenciarEquipe(usuario.perfil);
  const podePrazos = podeConduzirEtapas(usuario.perfil, papel);
  const contextoProjeto = { area: "PROJECT" as const };
  const pessoas = podeEquipe ? await pessoasParaEscolha() : [];

  const lead = projeto.members.find((m) => m.role === "LEAD");
  const advisor = projeto.members.find((m) => m.role === "ADVISOR");
  const colaboradores = projeto.members.filter((m) => m.role === "COLLABORATOR");

  const passos: PassoTela[] = ETAPAS.map((etapa) => {
    const s = projeto.steps.find((x) => x.stage === etapa);
    return {
      etapa,
      estado: s?.state ?? "PENDING",
      atrasada: s ? etapaAtrasada(s, hoje) && projeto.situation === "ACTIVE" : false,
      prevista: diaBr(s?.plannedDate ?? null),
      previstaIso: s?.plannedDate ? diaIso(s.plannedDate) : null,
      concluida: diaBr(s?.doneDate ?? null),
    };
  });
  const atrasado = projeto.situation === "ACTIVE" && (projetoAtrasado(projeto, projeto.steps, hoje) || passos.some((p) => p.atrasada));

  const producoes: ProducaoTela[] = projeto.productions.map((p) => ({
    id: p.id,
    tipo: p.kind,
    titulo: p.title,
    local: p.venue,
    modalidade: p.modality ?? "",
    situacao: p.status,
    dataIso: diaIso(p.date),
    data: diaBr(p.date) ?? "",
    link: p.url ?? "",
    documentos: p.documents.map((d) => paraDocumentoTela(d, usuario, contextoProjeto, papel)),
  }));
  const documentos = projeto.documents.map((d) => paraDocumentoTela(d, usuario, contextoProjeto, papel));
  const cep = projeto.ethics;

  const tipoRotulo = projeto.studyType === "OTHER" && projeto.studyTypeOther ? projeto.studyTypeOther : ROTULO_TIPO_ESTUDO[projeto.studyType as TipoEstudo];

  const etapaNumero = ETAPAS.indexOf(projeto.currentStage) + 1;
  const feitas = passos.filter((x) => x.estado === "DONE" || x.estado === "SKIPPED").length;
  const puladas = passos.filter((x) => x.estado === "SKIPPED").length;
  const prazo = projeto.situation === "ACTIVE" && projeto.dueDate ? prazoRelativo(projeto.dueDate, hoje) : null;
  const iniciais = (nome: string) =>
    nome
      .split(/\s+/)
      .filter((x) => !/^\d+$/.test(x) && !/^R\d$/.test(x))
      .slice(0, 2)
      .map((x) => x[0])
      .join("")
      .toUpperCase();
  const equipe = [
    ...(lead ? [{ m: lead, papel: "Responsável" }] : []),
    ...(advisor ? [{ m: advisor, papel: "Orientador" }] : []),
    ...colaboradores.map((c) => ({ m: c, papel: "Colaborador" })),
  ];

  return (
    <>
      <p className="mb-3 text-sm">
        <Link href="/cientifico/trabalhos" className="font-medium text-petrol-text hover:underline">
          Trabalhos
        </Link>
        <span className="text-ink-muted"> › {tipoRotulo}</span>
      </p>

      <header className="rounded-2xl border border-line bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 max-w-3xl">
            <h1 className="break-words text-[1.5rem] font-semibold leading-tight tracking-tight text-navy">{projeto.title}</h1>
            {projeto.description && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-secondary">{projeto.description}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {atrasado && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-danger/10 px-2.5 py-0.5 text-xs font-semibold text-danger">
                <AlertTriangle size={13} aria-hidden="true" />
                Atrasado
              </span>
            )}
            <span className="rounded-full bg-active px-2.5 py-0.5 text-xs font-semibold text-petrol-text">
              {projeto.situation === "ACTIVE" ? ROTULO_ETAPA[projeto.currentStage] : ROTULO_SITUACAO[projeto.situation]}
            </span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="rounded-md bg-bg px-2 py-0.5 font-semibold text-ink-secondary ring-1 ring-inset ring-line">{tipoRotulo}</span>
          <span className="rounded-md bg-bg px-2 py-0.5 font-semibold text-ink-secondary ring-1 ring-inset ring-line">{projeto.program}</span>
          {papel && <span className="rounded-md bg-active px-2 py-0.5 font-semibold text-petrol-text">Você participa</span>}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4">
          <div
            role="progressbar"
            aria-label="Etapas resolvidas"
            aria-valuemin={0}
            aria-valuemax={ETAPAS.length}
            aria-valuenow={feitas}
            className="h-2 min-w-40 flex-1 overflow-hidden rounded-full bg-active"
          >
            <div className="h-full rounded-full bg-petrol" style={{ width: `${(feitas / ETAPAS.length) * 100}%` }} />
          </div>
          <p className="text-[13px] text-ink-secondary">
            {projeto.situation === "ACTIVE" && projeto.currentStage !== "CLOSED" ? `Etapa ${etapaNumero} de ${ETAPAS.length}` : "Concluído"}
            {puladas > 0 && ` · ${puladas} não se aplica${puladas > 1 ? "m" : ""}`}
            {prazo && (
              <>
                {" · prazo "}
                {diaBr(projeto.dueDate)} (<span className={prazo.tom === "vencido" ? "font-semibold text-danger" : prazo.tom === "perto" ? "font-semibold text-warning" : ""}>{prazo.texto}</span>)
              </>
            )}
          </p>
        </div>

        {podeEditar && (
          <Recolhivel rotulo="Editar dados do trabalho">
            <FormularioEditarProjeto
              projetoId={projeto.id}
              podeDefinirPrazo={podePrazos}
              valores={{
                titulo: projeto.title,
                descricao: projeto.description ?? "",
                tipo: projeto.studyType,
                tipoOutro: projeto.studyTypeOther ?? "",
                inicio: diaIso(projeto.startDate),
                prazo: diaIso(projeto.dueDate),
                situacao: projeto.situation,
              }}
            />
          </Recolhivel>
        )}
      </header>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Secao
            titulo="Linha do tempo"
            acao={<span className="text-xs text-ink-muted">{podePrazos ? "Escolha uma etapa para atualizar." : "Escolha uma etapa para ver as datas."}</span>}
          >
            <LinhaDoTempo projetoId={projeto.id} passos={passos} podeConduzir={podePrazos} />
          </Secao>

          <Secao titulo="Arquivos do trabalho">
            <ListaDocumentos docs={documentos} vazio="Nenhum arquivo enviado ainda." />
            {podeEditar && (
              <Recolhivel rotulo="Enviar arquivo ou link">
                <EnvioDocumento projetoId={projeto.id} />
              </Recolhivel>
            )}
          </Secao>

          <Secao titulo="Produções (congressos e publicações)">
            <PainelProducoes projetoId={projeto.id} producoes={producoes} podeEditar={podeEditar} />
          </Secao>
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <Secao titulo="Equipe">
            {equipe.length === 0 ? (
              <p className="text-ink-muted">Ninguém na equipe ainda.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {equipe.map(({ m, papel: p }) => {
                  const ano = m.user.residentProfile?.year;
                  return (
                    <li key={m.userId} className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                          p === "Orientador" ? "bg-petrol text-white" : p === "Responsável" ? "bg-navy text-white" : "bg-active text-petrol-text"
                        }`}
                      >
                        {iniciais(m.user.name)}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-navy">
                          <span className="truncate">{m.user.name}</span>
                          {ano && <EtiquetaAno ano={ano} />}
                        </span>
                        <span className="block text-xs text-ink-muted">{p}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {podeEquipe && (
              <Recolhivel rotulo="Editar equipe (responsável, orientador e colaboradores)">
                <FormularioEquipe
                  projetoId={projeto.id}
                  pessoas={pessoas}
                  inicial={{
                    responsavelId: lead?.userId ?? "",
                    orientadorId: advisor?.userId ?? "",
                    colaboradorIds: colaboradores.map((c) => c.userId),
                  }}
                />
              </Recolhivel>
            )}
          </Secao>

          <Secao titulo="Datas e comitê de ética (CEP)">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
              <div><dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Início</dt><dd className="font-medium text-navy">{diaBr(projeto.startDate) ?? "—"}</dd></div>
              <div><dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Prazo previsto</dt><dd className="font-medium text-navy">{diaBr(projeto.dueDate) ?? "não definido"}</dd></div>
              <div className="col-span-2"><dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Protocolo (CAAE)</dt><dd className="break-all font-medium tabular-nums text-navy">{cep?.protocolNumber ?? "—"}</dd></div>
              <div><dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Submissão</dt><dd className="font-medium text-navy">{diaBr(cep?.submittedAt ?? null) ?? "—"}</dd></div>
              <div><dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Parecer</dt><dd className="font-medium text-navy">{diaBr(cep?.opinionAt ?? null) ?? "—"}</dd></div>
              <div className="col-span-2">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Resultado</dt>
                <dd className="mt-0.5">
                  {cep?.result ? (
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${COR_CEP[cep.result]}`}>{ROTULO_RESULTADO_CEP[cep.result]}</span>
                  ) : (
                    <span className="text-ink-muted">Ainda não submetido</span>
                  )}
                </dd>
              </div>
            </dl>
            {podeEditar && (
              <Recolhivel rotulo="Atualizar dados do CEP">
                <FormularioCep
                  projetoId={projeto.id}
                  inicial={{
                    protocolo: cep?.protocolNumber ?? "",
                    submissao: diaIso(cep?.submittedAt ?? null),
                    parecer: diaIso(cep?.opinionAt ?? null),
                    resultado: cep?.result ?? "",
                  }}
                />
              </Recolhivel>
            )}
          </Secao>

          <Secao titulo="Histórico de atualizações">
            {podeEditar && (
              <div className="mb-4">
                <FormularioComentario projetoId={projeto.id} />
              </div>
            )}
            {projeto.updates.length === 0 ? (
              <p className="text-ink-muted">Sem atualizações ainda.</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {projeto.updates.map((u) => (
                  <li key={u.id} className={`border-l-2 pl-3 ${u.kind === "COMMENT" ? "border-gold" : "border-line"}`}>
                    {u.kind === "COMMENT" ? (
                      <>
                        <p className="text-navy">
                          <b>{u.author?.name ?? "Alguém"}</b> comentou
                        </p>
                        <p className="whitespace-pre-line">{u.message}</p>
                      </>
                    ) : (
                      <p>
                        {u.author && <b className="text-navy">{u.author.name} </b>}
                        {u.message}
                      </p>
                    )}
                    <p className="text-xs text-ink-muted">
                      {formatarData(u.createdAt)} às{" "}
                      {new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(u.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Secao>

          {podeFazer(usuario.perfil, "cientifico.excluir_projeto") && (
            <section className="rounded-2xl border border-danger/30 bg-surface p-6 shadow-card">
              <h2 className="text-base font-semibold tracking-tight text-navy">Zona da coordenação</h2>
              <p className="mb-3 mt-1 text-sm text-ink-secondary">Excluir apaga o trabalho, as produções e todos os arquivos. Não há como desfazer.</p>
              <BotaoAcao
                acao={excluirProjeto.bind(null, projeto.id)}
                rotulo="Excluir trabalho"
                variante="discreto"
                perigo
                tituloConfirmacao="Excluir o trabalho?"
                confirmacao={`"${projeto.title}" será apagado de forma definitiva, junto com a linha do tempo, as produções e todos os arquivos. Essa ação não pode ser desfeita.`}
              />
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
