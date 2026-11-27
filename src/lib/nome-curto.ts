/**
 * Nome curto para etiquetas apertadas: "Ana Ribeiro" vira "Ana R.". Nomes fictícios do tipo
 * "Residente R1 3" viram "Residente 3" (o ano já aparece na etiqueta ao lado).
 */
export function nomeCurto(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  if (partes.length < 2) return nome;
  const ultimo = partes[partes.length - 1];
  if (/^\d+$/.test(ultimo)) return `${partes[0]} ${ultimo}`;
  return `${partes[0]} ${ultimo[0]}.`;
}
