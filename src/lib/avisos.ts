import type { Perfil } from "@/lib/rbac/permissoes";

/** Categorias de aviso (ex.: provas e obrigações da residência). */
export const CATEGORIAS_AVISO = ["Geral", "Prova", "Obrigação", "Evento"] as const;

export type AnoResidencia = "R1" | "R2" | "R3";

export type PublicoAviso = {
  audience: "ALL" | "YEAR" | "ROLE";
  targetYear: AnoResidencia | null;
  targetRole: Perfil | null;
};

export type LeitorAviso = { perfil: Perfil; ano: AnoResidencia | null };

/** O aviso é destinado a este leitor? A coordenação vê todos (a regra de gestão fica fora daqui). */
export function avisoDestinadoA(aviso: PublicoAviso, leitor: LeitorAviso): boolean {
  switch (aviso.audience) {
    case "ALL":
      return true;
    case "YEAR":
      return leitor.perfil === "RESIDENT" && leitor.ano !== null && leitor.ano === aviso.targetYear;
    case "ROLE":
      return leitor.perfil === aviso.targetRole;
  }
}

/** Expira no fim do dia `expiraEm` (aaaa-mm-dd). Sem data, nunca expira. */
export function avisoExpirado(expiraEm: string | null, hoje: string): boolean {
  return expiraEm !== null && expiraEm < hoje;
}

const ROTULO_PERFIL_PLURAL: Record<Perfil, string> = {
  COORDINATOR: "Coordenação",
  PRECEPTOR: "Preceptores",
  RESIDENT: "Residentes",
  GRADUATE: "Egressos",
};

export function rotuloPublico(aviso: PublicoAviso): string {
  switch (aviso.audience) {
    case "ALL":
      return "Todos";
    case "YEAR":
      return `Residentes ${aviso.targetYear ?? ""}`.trim();
    case "ROLE":
      return aviso.targetRole ? ROTULO_PERFIL_PLURAL[aviso.targetRole] : "Perfil";
  }
}
