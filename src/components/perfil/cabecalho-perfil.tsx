import { MessageCircle, Phone } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { formatarTelefone, linkWhatsApp } from "@/lib/perfil";

/** Foto, nome, e-mail e perfil da pessoa (topo do perfil). */
export function CabecalhoPerfil({
  nome,
  email,
  foto,
  perfil,
  ano,
}: {
  nome: string;
  email: string;
  foto: string | null;
  perfil: string;
  ano?: "R1" | "R2" | "R3" | "E" | null;
}) {
  return (
    <div className="flex items-center gap-4">
      <Avatar nome={nome} foto={foto} tamanho={72} />
      <div className="min-w-0">
        <p className="truncate text-lg font-semibold text-navy">{nome}</p>
        <p className="truncate text-sm text-ink-secondary">{email}</p>
        <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-ink-secondary">
          {ano && <EtiquetaAno ano={ano} />}
          {perfil}
        </p>
      </div>
    </div>
  );
}

/** Telefone formatado, com os botões de ligar e de abrir no WhatsApp. */
export function Telefone({ digitos }: { digitos: string | null }) {
  if (!digitos) return <span className="text-ink-muted">Não informado</span>;
  const whatsapp = linkWhatsApp(digitos);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="tabular-nums text-ink">{formatarTelefone(digitos)}</span>
      <a href={`tel:+55${digitos}`} className="inline-flex items-center gap-1 text-[13px] font-medium text-petrol-text hover:underline">
        <Phone size={14} aria-hidden="true" /> Ligar
      </a>
      {whatsapp && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[13px] font-medium text-petrol-text hover:underline"
        >
          <MessageCircle size={14} aria-hidden="true" /> WhatsApp
        </a>
      )}
    </span>
  );
}
