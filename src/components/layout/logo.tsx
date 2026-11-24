import Image from "next/image";

type LogoProps = {
  /** Mostra o subtítulo (use só com 240 px de largura ou mais). */
  comSubtitulo?: boolean;
};

export function LogoSimbolo() {
  return (
    <Image src="/marca/menu-claro-48.png" alt="Atlas" width={40} height={40} />
  );
}

export function Logo({ comSubtitulo = false }: LogoProps) {
  return (
    <div className="flex items-center gap-3">
      <Image
        src="/marca/menu-claro-48.png"
        alt=""
        width={40}
        height={40}
        priority
      />
      <div className="leading-none">
        <div className="text-xl font-bold uppercase tracking-[0.16em] text-navy">
          Atlas
        </div>
        <div className="mt-1.5 h-px w-full bg-gold" aria-hidden="true" />
        {comSubtitulo && (
          <div className="mt-1.5 text-[10px] font-semibold uppercase tracking-wide text-petrol">
            Plataforma Integrada de Formação Médica
          </div>
        )}
      </div>
    </div>
  );
}
