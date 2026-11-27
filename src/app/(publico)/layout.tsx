import Image from "next/image";
import { Logo } from "@/components/layout/logo";
import { COPYRIGHT, SUBTITULO } from "@/lib/marca";

/**
 * Telas públicas (login e primeiro acesso), com a tela dividida entre azul e branco:
 * no computador, painel de marca à esquerda e formulário à direita; no celular, o painel de marca
 * fica no topo e o formulário sobe sobre ele como uma folha branca de cantos arredondados.
 */
export default function LayoutPublico({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside
        aria-hidden="true"
        className="relative flex shrink-0 flex-col justify-between gap-10 overflow-hidden bg-navy px-7 pb-20 pt-9 text-white sm:px-10 lg:gap-0 lg:p-12 xl:p-16"
      >
        {/* Brilhos suaves e o símbolo ampliado como marca d'água. */}
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-turquoise/20 blur-3xl lg:h-96 lg:w-96" />
        <div className="pointer-events-none absolute -bottom-32 right-0 h-80 w-80 rounded-full bg-petrol/30 blur-3xl lg:h-[28rem] lg:w-[28rem]" />
        <Image
          src="/marca/atlas-simbolo-negativo-512.png"
          alt=""
          width={640}
          height={640}
          className="pointer-events-none absolute -bottom-14 -right-16 w-72 max-w-none opacity-[0.09] sm:w-80 lg:-bottom-24 lg:-right-24 lg:w-[34rem] lg:opacity-[0.07]"
        />

        <div className="relative">
          <Logo tema="escuro" comSimbolo={false} />
        </div>

        <div className="relative max-w-md">
          <p className="text-[1.65rem] font-semibold leading-tight tracking-tight sm:text-3xl lg:text-4xl">
            {SUBTITULO}
          </p>
          <div className="mt-4 h-px w-14 bg-gold lg:mt-5 lg:w-16" />
          <p className="mt-4 hidden text-base leading-relaxed text-white/75 sm:block lg:mt-5">
            Residência médica. Acesso para residentes, preceptores e coordenação.
          </p>
        </div>

        <div className="hidden lg:block" />
      </aside>

      <main className="relative z-10 -mt-9 flex flex-1 items-start justify-center rounded-t-[2rem] bg-bg px-6 pb-12 pt-10 shadow-[0_-12px_32px_-18px_rgb(23_50_77/0.45)] sm:px-10 lg:mt-0 lg:items-center lg:rounded-none lg:py-10 lg:shadow-none">
        <div className="w-full max-w-md animate-entrada">
          {children}
          <p className="mt-10 text-center text-xs text-ink-muted">{COPYRIGHT}</p>
        </div>
      </main>
    </div>
  );
}
