import Image from "next/image";

type LogoProps = {
  /** Mostra o subtítulo (use só com 240 px de largura ou mais). */
  comSubtitulo?: boolean;
  /** Versão grande, para a tela de login. */
  grande?: boolean;
};

export function LogoSimbolo() {
  return (
    <Image src="/marca/menu-claro-48.png" alt="Atlas" width={40} height={40} />
  );
}

export function Logo({ comSubtitulo = false, grande = false }: LogoProps) {
  const lado = grande ? 96 : 40;
  return (
    <div className={`flex items-center ${grande ? "gap-5" : "gap-3"}`}>
      <Image
        src={grande ? "/marca/menu-claro-96.png" : "/marca/menu-claro-48.png"}
        alt=""
        width={lado}
        height={lado}
        priority
      />
      <div className="leading-none">
        <div
          className={`font-bold uppercase tracking-[0.16em] text-navy ${
            grande ? "text-5xl" : "text-xl"
          }`}
        >
          Atlas
        </div>
        <div className="mt-2 h-px w-full bg-gold" aria-hidden="true" />
        {comSubtitulo && (
          <div
            className={`mt-2 font-semibold uppercase tracking-wide text-petrol ${
              grande ? "text-xs" : "text-[10px]"
            }`}
          >
            Plataforma Integrada de Formação Médica
          </div>
        )}
      </div>
    </div>
  );
}
