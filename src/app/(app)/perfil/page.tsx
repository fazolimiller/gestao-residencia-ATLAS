import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { loginGoogleAtivo } from "@/lib/auth/auth";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { formatarCpf, formatarTelefone } from "@/lib/perfil";
import { ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { CabecalhoPerfil } from "@/components/perfil/cabecalho-perfil";
import { FormularioPerfil } from "./formulario";

export const metadata: Metadata = { title: "Meu perfil" };

/** Perfil da própria pessoa. A coordenação também vê e edita (Usuários › Ver perfil). */
export default async function MeuPerfil() {
  const usuario = await exigirUsuario();
  const dados = await db.user.findUniqueOrThrow({
    where: { id: usuario.id },
    select: {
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

  return (
    <>
      <CabecalhoPagina titulo="Meu perfil" descricao="Seus dados de contato. Mantenha o telefone e o contato de emergência atualizados." />

      <div className="grid max-w-5xl gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <section aria-label="Resumo" className="h-fit rounded-2xl border border-line bg-surface p-5 shadow-card">
          <CabecalhoPerfil
            nome={usuario.nome}
            email={usuario.email}
            foto={usuario.foto}
            perfil={ROTULO_PERFIL[usuario.perfil]}
            ano={usuario.perfil === "RESIDENT" ? dados.residentProfile?.year : null}
          />
          <div className="mt-5 space-y-3 border-t border-line pt-4 text-[13px] leading-relaxed text-ink-secondary">
            <p>
              <span className="font-semibold text-navy">Foto: </span>
              {usuario.foto
                ? "vem da sua conta Google e é atualizada a cada entrada pelo Google."
                : loginGoogleAtivo
                  ? "entre pelo botão “Entrar com Google” para usar a foto da sua conta Google."
                  : "aparecem as suas iniciais."}
            </p>
            <p>
              <span className="font-semibold text-navy">E-mail: </span>é o seu acesso ao Atlas. Para trocá-lo, fale com a coordenação.
            </p>
            <p className="flex items-start gap-2">
              <Lock size={14} className="mt-0.5 shrink-0 text-ink-muted" aria-hidden="true" />
              Telefone, contato de emergência, endereço e documentos só são vistos por você e pela coordenação.
            </p>
          </div>
        </section>

        <section aria-label="Editar perfil" className="rounded-2xl border border-line bg-surface p-6 shadow-card">
          <FormularioPerfil
            inicial={{
              nome: usuario.nome,
              telefone: dados.phone ? formatarTelefone(dados.phone) : "",
              emergenciaNome: dados.emergencyName ?? "",
              emergenciaTelefone: dados.emergencyPhone ? formatarTelefone(dados.emergencyPhone) : "",
              endereco: dados.address ?? "",
              nascimento: dados.birthDate ? dados.birthDate.toISOString().slice(0, 10) : "",
              crm: dados.crm ?? "",
              crmUf: dados.crmState ?? "",
              cpf: dados.cpf ? formatarCpf(dados.cpf) : "",
              rg: dados.rg ?? "",
            }}
          />
        </section>
      </div>
    </>
  );
}
