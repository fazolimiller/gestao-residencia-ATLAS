/** Matriz de escala ("Matriz 2027 (3)"): o nome curto mantém o número da vaga, "Matriz (3)". */
function matrizCurta(nome: string): string | null {
  const m = /^Matriz \d{4} \((\d+)\)$/.exec(nome.trim());
  return m ? `Matriz (${m[1]})` : null;
}

/**
 * Nome curto para etiquetas apertadas: "Ana Ribeiro" vira "Ana R.". Nomes fictícios do tipo
 * "Residente R1 3" viram "Residente 3" (o ano já aparece na etiqueta ao lado).
 */
export function nomeCurto(nome: string): string {
  const matriz = matrizCurta(nome);
  if (matriz) return matriz;
  const partes = nome.trim().split(/\s+/);
  if (partes.length < 2) return nome;
  const ultimo = partes[partes.length - 1];
  if (/^\d+$/.test(ultimo)) return `${partes[0]} ${ultimo}`;
  return `${partes[0]} ${ultimo[0]}.`;
}

/** Partículas que não contam como sobrenome ("Ana de Souza" vira "Ana S."). */
const PARTICULAS = new Set(["da", "das", "de", "del", "di", "do", "dos", "du", "e"]);

/**
 * Nome nos PDFs exportados: primeiro nome e a inicial do primeiro sobrenome ("João Silva Santos" vira
 * "João S."). Nomes fictícios do tipo "Residente R1 3" ficam inteiros (no PDF não há etiqueta do ano).
 */
export function nomeParaPdf(nome: string): string {
  const matriz = matrizCurta(nome);
  if (matriz) return matriz;
  const partes = nome.trim().split(/\s+/);
  if (partes.length < 2 || /^\d+$/.test(partes[partes.length - 1])) return nome.trim();
  const sobrenome = partes.slice(1).find((p) => !PARTICULAS.has(p.toLowerCase()));
  return sobrenome ? `${partes[0]} ${sobrenome[0].toUpperCase()}.` : partes[0];
}

/** Iniciais para o avatar: "Ana Ribeiro" vira "AR" (ignora números e o ano, como "R1"). */
export function iniciais(nome: string): string {
  return nome
    .split(/\s+/)
    .filter((x) => x && !/^\d+$/.test(x) && !/^R\d$/.test(x))
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
}
