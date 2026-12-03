import { redirect } from "next/navigation";

/** "Folgas" virou "Trocas": endereço antigo (favoritos e avisos antigos) leva à página nova. */
export default function FolgasAntigo() {
  redirect("/escalas/trocas");
}
