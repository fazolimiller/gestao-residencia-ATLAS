import { redirect } from "next/navigation";

/** A tela de plantões foi unificada em "Escala do mês". */
export default function Plantoes() {
  redirect("/escalas/mes");
}
