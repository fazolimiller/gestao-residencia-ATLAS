import type { Metadata } from "next";
import { loginGoogleAtivo } from "@/lib/auth/auth";
import { exigirPermissao } from "@/lib/auth/sessao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { FormularioNovoUsuario } from "./formulario";

export const metadata: Metadata = { title: "Nova conta" };

export default async function NovoUsuario() {
  await exigirPermissao("usuarios.gerenciar");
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
        <FormularioNovoUsuario googleAtivo={loginGoogleAtivo} />
      </div>
    </>
  );
}
