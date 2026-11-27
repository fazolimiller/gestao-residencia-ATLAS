import Image from "next/image";
import { SUBTITULO } from "@/lib/marca";

type LogoProps = {
  /** Mostra o subtítulo (use só com 240 px de largura ou mais). */
  comSubtitulo?: boolean;
  /** Versão grande, para a tela de login. */
  grande?: boolean;
  /** "escuro" é para usar sobre fundo azul-marinho (símbolo negativo e texto branco). */
  tema?: "claro" | "escuro";
  /** Mostra o símbolo ao lado do nome (padrão: sim). */
  comSimbolo?: boolean;
};

export function LogoSimbolo() {
  return (
    <Image src="/marca/atlas-simbolo-colorido-512.png" alt="Atlas" width={40} height={40} />
  );
}

export function Logo({ comSubtitulo = false, grande = false, tema = "claro", comSimbolo = true }: LogoProps) {
  const lado = grande ? 96 : 40;
  const escuro = tema === "escuro";
  return (
    <div className={`flex items-center ${grande ? "gap-5" : "gap-3"}`}>
      {comSimbolo && (
        <Image
          src={escuro ? "/marca/atlas-simbolo-negativo-512.png" : "/marca/atlas-simbolo-colorido-512.png"}
          alt=""
          width={lado}
          height={lado}
          priority
        />
      )}
      <div className="leading-none">
        <div
          className={`font-bold uppercase tracking-[0.16em] ${escuro ? "text-white" : "text-navy"} ${
            grande ? "text-5xl" : "text-xl"
          }`}
        >
          Atlas
        </div>
        <div className="mt-2 h-px w-full bg-gold" aria-hidden="true" />
        {comSubtitulo && (
          <div
            className={`mt-2 font-semibold uppercase tracking-wide ${escuro ? "text-turquoise" : "text-petrol-text"} ${
              grande ? "text-xs" : "text-[10px]"
            }`}
          >
            {SUBTITULO}
          </div>
        )}
      </div>
    </div>
  );
}
