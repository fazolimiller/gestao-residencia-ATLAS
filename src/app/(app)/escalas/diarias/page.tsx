import { redirect } from "next/navigation";

/** As escalas diárias foram unificadas em "Escala do mês". */
export default function Diarias() {
  redirect("/escalas/mes");
}
