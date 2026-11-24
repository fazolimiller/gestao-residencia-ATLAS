import { redirect } from "next/navigation";

/** O grupo "Escalas" do menu só abre e fecha; a tela principal do grupo é a Escala do mês. */
export default function Escalas() {
  redirect("/escalas/mes");
}
