import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { formatarCpf, formatarTelefone, fotoGoogleValida } from "@/lib/perfil";
import { formatarDiaCalendario } from "@/lib/datas";
import { FormularioPerfil } from "@/app/(app)/perfil/formulario";
import { ehPerfil, ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { CabecalhoPerfil, Telefone } from "@/components/perfil/cabecalho-perfil";

export const metadata: Metadata = { title: "Perfil" };

/** Perfil de outra pessoa, só para a coordenação, que também pode corrigir os dados. */
export default async function PerfilDoUsuario({ params }: PageProps<"/admin/usuarios/[id]">) {
  await exigirPermissao("usuarios.gerenciar");
  const { id } = await params;
  const u = await db.user.findUnique({
    where: { id },
    select: {
      name: true,
      email: true,
      image: true,
      role: true,
      phone: true,
      emergencyName: true,
      emergencyPhone: true,
      address: true,
      birthDate: true,
      crm: true,
      crmState: true,
      cpf: true,
      rg: true,
      residentProfile: { select: { year: true } },
    },
  });
  if (!u || !ehPerfil(u.role)) notFound();

  const naoInformado = <span className="text-ink-muted">Não informado</span>;
  const linha = (rotulo: string, valor: React.ReactNode) => (
    <div className="grid gap-1 border-b border-line py-3 last:border-0 sm:grid-cols-[12rem_minmax(0,1fr)]">
      <dt className="text-[13px] font-semibold text-navy">{rotulo}</dt>
      <dd className="text-sm">{valor}</dd>
    </div>
  );

  return (
    <>
      <Link href="/admin/usuarios" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-navy">
        <ArrowLeft size={15} aria-hidden="true" /> Usuários
      </Link>
      <CabecalhoPagina titulo="Perfil" descricao="Dados de contato da pessoa. Ela e a coordenação podem editá-los; a alteração fica na auditoria." />
      <section className="max-w-3xl rounded-2xl border border-line bg-surface p-6 shadow-card">
        <CabecalhoPerfil
          nome={u.name}
          email={u.email}
          foto={fotoGoogleValida(u.image) ? u.image : null}
          perfil={ROTULO_PERFIL[u.role]}
          ano={u.role === "RESIDENT" ? u.residentProfile?.year : null}
        />
        <dl className="mt-5 border-t border-line">
          {linha("Telefone", <Telefone digitos={u.phone} />)}
          {linha(
            "Contato de emergência",
            u.emergencyName ? (
              <span className="flex flex-col gap-1">
                <span className="text-ink">{u.emergencyName}</span>
                <Telefone digitos={u.emergencyPhone} />
              </span>
            ) : (
              <span className="text-ink-muted">Não informado</span>
            ),
          )}
          {linha("Data de nascimento", u.birthDate ? <span className="tabular-nums text-ink">{formatarDiaCalendario(u.birthDate)}</span> : naoInformado)}
          {linha("CRM", u.crm ? <span className="tabular-nums text-ink">{u.crm}/{u.crmState}</span> : naoInformado)}
          {linha("CPF", u.cpf ? <span className="tabular-nums text-ink">{formatarCpf(u.cpf)}</span> : naoInformado)}
          {linha("RG", u.rg ? <span className="text-ink">{u.rg}</span> : naoInformado)}
          {linha("Endereço", u.address ? <span className="whitespace-pre-line text-ink">{u.address}</span> : <span className="text-ink-muted">Não informado</span>)}
        </dl>
      </section>
      <section aria-label="Editar perfil" className="mt-6 max-w-3xl rounded-2xl border border-line bg-surface p-6 shadow-card">
        <h2 className="mb-4 text-base font-semibold text-navy">Editar dados</h2>
        <FormularioPerfil
          usuarioId={id}
          inicial={{
            nome: u.name,
            telefone: u.phone ? formatarTelefone(u.phone) : "",
            emergenciaNome: u.emergencyName ?? "",
            emergenciaTelefone: u.emergencyPhone ? formatarTelefone(u.emergencyPhone) : "",
            endereco: u.address ?? "",
            nascimento: u.birthDate ? u.birthDate.toISOString().slice(0, 10) : "",
            crm: u.crm ?? "",
            crmUf: u.crmState ?? "",
            cpf: u.cpf ? formatarCpf(u.cpf) : "",
            rg: u.rg ?? "",
          }}
        />
      </section>
    </>
  );
}
