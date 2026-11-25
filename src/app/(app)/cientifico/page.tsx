import { redirect } from "next/navigation";

/** O grupo "Científico" do menu só abre e fecha; a tela principal do grupo é a lista de Trabalhos. */
export default function Cientifico() {
  redirect("/cientifico/trabalhos");
}
