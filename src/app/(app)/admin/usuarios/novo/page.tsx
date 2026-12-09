import type { Metadata } from "next";
import { loginGoogleAtivo } from "@/lib/auth/auth";
import { exigirPermissao } from "@/lib/auth/sessao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { db } from "@/lib/db";
import { FormularioNovoUsuario } from "./formulario";

export const metadata: Metadata = { title: "Nova conta" };

export default async function NovoUsuario() {
  await exigirPermissao("usuarios.gerenciar");
  // Matrizes de escala ainda sem dono: ao escolher uma, ela vira a conta do R1, com a escala já feita.
  const matrizes = await db.user.findMany({
    where: { role: "PLACEHOLDER" },
    select: { id: true, name: true, residentProfile: { select: { startDate: true } } },
  });
  const opcoes = matrizes
    .map((m) => ({ id: m.id, nome: m.name, inicio: m.residentProfile?.startDate.toISOString().slice(0, 10) ?? "" }))
    .sort((a, b) => a.inicio.localeCompare(b.inicio) || a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
  return (
    <>
      <CabecalhoPagina
        titulo="Nova conta"
        descricao={
          loginGoogleAtivo
            ? "Escolha como a pessoa vai entrar: só com a conta Google do e-mail informado, ou com uma senha temporária que ela troca no primeiro acesso."
            : "A pessoa receberá uma senha temporária e deverá trocá-la no primeiro acesso."
        }
      />
      <div className="max-w-xl rounded-lg border border-line bg-surface p-5">
        <FormularioNovoUsuario googleAtivo={loginGoogleAtivo} matrizes={opcoes} />
      </div>
    </>
  );
}
