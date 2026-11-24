import { dentroDoPeriodo, diasEntre, ehDiaUtil, periodosSeSobrepoem } from "./datas";
import type {
  Alerta,
  AtribuicaoDiaria,
  Dia,
  Folga,
  LocalDiario,
  Periodo,
  PlantaoAtribuido,
} from "./tipos";

/**
 * Alertas de conflito de escala. Nenhum bloqueia a gravação: servem para a coordenação revisar.
 * Sobreaviso (STANDBY) nunca gera conflito.
 */

function ehPlantaoPresencial(p: PlantaoAtribuido) {
  return p.tipo !== "STANDBY";
}

/**
 * Mesmo residente em dois plantões do mesmo tipo no mesmo dia (mesmo horário).
 * Diurno (7h às 19h) seguido de noturno (19h às 22h) não se sobrepõe.
 */
export function plantoesSobrepostos(atribuicoes: PlantaoAtribuido[]): Alerta[] {
  const porChave = new Map<string, PlantaoAtribuido[]>();
  for (const a of atribuicoes.filter(ehPlantaoPresencial)) {
    const chave = `${a.residenteId}|${a.data}|${a.tipo}`;
    porChave.set(chave, [...(porChave.get(chave) ?? []), a]);
  }
  const alertas: Alerta[] = [];
  for (const grupo of porChave.values()) {
    if (grupo.length < 2) continue;
    alertas.push({
      codigo: "PLANTAO_SOBREPOSTO",
      residenteId: grupo[0].residenteId,
      data: grupo[0].data,
      referencias: grupo.map((g) => g.plantaoId),
    });
  }
  return alertas;
}

/**
 * Plantão diurno (7h às 19h) cadastrado em dia útil: nesses dias esse horário é rotina,
 * então o plantão provavelmente é um engano. Só avisa; não bloqueia.
 */
export function diurnoEmDiaUtil(
  plantoes: { id: string; data: Dia; tipo: PlantaoAtribuido["tipo"] }[],
  feriados: ReadonlySet<Dia>,
): Alerta[] {
  return plantoes
    .filter((p) => p.tipo === "DAY" && ehDiaUtil(p.data, feriados))
    .map((p) => ({ codigo: "DIURNO_EM_DIA_UTIL" as const, data: p.data, referencias: [p.id] }));
}

/** Plantão presencial em dia de folga (aprovada ou planejada) do residente. */
export function plantoesEmFolga(atribuicoes: PlantaoAtribuido[], folgas: Folga[]): Alerta[] {
  const alertas: Alerta[] = [];
  for (const a of atribuicoes.filter(ehPlantaoPresencial)) {
    const folga = folgas.find(
      (f) =>
        f.residenteId === a.residenteId &&
        f.atribuicaoOrigemId !== a.atribuicaoId &&
        dentroDoPeriodo(a.data, f),
    );
    if (folga) {
      alertas.push({
        codigo: "PLANTAO_EM_FOLGA",
        residenteId: a.residenteId,
        data: a.data,
        referencias: [a.plantaoId, folga.id],
      });
    }
  }
  return alertas;
}

/** Plantão presencial durante as férias do residente. */
export function plantoesEmFerias(atribuicoes: PlantaoAtribuido[], periodos: Periodo[]): Alerta[] {
  const alertas: Alerta[] = [];
  for (const a of atribuicoes.filter(ehPlantaoPresencial)) {
    const ferias = periodos.find(
      (p) => p.tipo === "FERIAS" && p.residenteId === a.residenteId && dentroDoPeriodo(a.data, p),
    );
    if (ferias) {
      alertas.push({
        codigo: "PLANTAO_EM_FERIAS",
        residenteId: a.residenteId,
        data: a.data,
        referencias: [a.plantaoId, ferias.id],
      });
    }
  }
  return alertas;
}

/** Residente em estágio externo escalado em plantão de local interno. */
export function externoEmPlantaoInterno(
  atribuicoes: PlantaoAtribuido[],
  periodos: Periodo[],
): Alerta[] {
  const alertas: Alerta[] = [];
  for (const a of atribuicoes.filter((x) => ehPlantaoPresencial(x) && x.localInterno)) {
    const estagio = periodos.find(
      (p) =>
        p.tipo === "ESTAGIO" &&
        p.externo &&
        p.residenteId === a.residenteId &&
        dentroDoPeriodo(a.data, p),
    );
    if (estagio) {
      alertas.push({
        codigo: "EXTERNO_EM_PLANTAO_INTERNO",
        residenteId: a.residenteId,
        data: a.data,
        referencias: [a.plantaoId, estagio.id],
      });
    }
  }
  return alertas;
}

/** Estágios (ou férias) do mesmo residente com períodos que se cruzam. */
export function estagiosSobrepostos(periodos: Periodo[]): Alerta[] {
  const alertas: Alerta[] = [];
  const ordenados = [...periodos].sort((a, b) => a.inicio.localeCompare(b.inicio));
  for (let i = 0; i < ordenados.length; i++) {
    for (let j = i + 1; j < ordenados.length; j++) {
      const a = ordenados[i];
      const b = ordenados[j];
      if (a.residenteId !== b.residenteId) continue;
      if (periodosSeSobrepoem(a, b)) {
        alertas.push({
          codigo: "ESTAGIOS_SOBREPOSTOS",
          residenteId: a.residenteId,
          data: b.inicio,
          referencias: [a.id, b.id],
        });
      }
    }
  }
  return alertas;
}

/**
 * Escalas diárias: em todo dia útil, cada local com exigência precisa do mínimo de residentes,
 * e quem cobre não pode estar em estágio (interno ou externo) nem de férias.
 */
export function coberturaDiaria(args: {
  inicio: Dia;
  fim: Dia;
  locais: LocalDiario[];
  atribuicoes: AtribuicaoDiaria[];
  periodos: Periodo[];
  feriados: ReadonlySet<Dia>;
}): Alerta[] {
  const { inicio, fim, locais, atribuicoes, periodos, feriados } = args;
  const alertas: Alerta[] = [];

  for (const dia of diasEntre(inicio, fim)) {
    if (!ehDiaUtil(dia, feriados)) continue;

    for (const local of locais) {
      const doDia = atribuicoes.filter((a) => a.data === dia && a.localId === local.id);
      const indisponiveis = doDia.filter((a) =>
        periodos.some((p) => p.residenteId === a.residenteId && dentroDoPeriodo(dia, p)),
      );

      for (const a of indisponiveis) {
        alertas.push({
          codigo: "RESIDENTE_INDISPONIVEL",
          residenteId: a.residenteId,
          localId: local.id,
          data: dia,
          referencias: [a.id],
        });
      }

      const validos = doDia.length - indisponiveis.length;
      if (local.exigidos > 0 && validos < local.exigidos) {
        alertas.push({
          codigo: "FALTA_COBERTURA",
          localId: local.id,
          data: dia,
          faltam: local.exigidos - validos,
          referencias: doDia.map((a) => a.id),
        });
      }
    }
  }
  return alertas;
}
