import { redirect } from "next/navigation";

/** Os avisos agora ficam no painel da tela Início; este endereço antigo leva até lá. */
export default function Avisos() {
  redirect("/#avisos");
}
