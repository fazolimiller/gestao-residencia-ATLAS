import Image from "next/image";
import { Logo } from "@/components/layout/logo";

/**
 * Telas públicas (login e primeiro acesso): painel de marca à esquerda (só em telas grandes)
 * e formulário à direita. No celular, só o formulário, com a logo no topo.
 */
export default function LayoutPublico({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside
        aria-hidden="true"
        className="relative hidden flex-col justify-between overflow-hidden bg-navy p-12 text-white lg:flex xl:p-16"
      >
        {/* Brilhos suaves e o símbolo ampliado como marca d'água. */}
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-turquoise/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 right-0 h-[28rem] w-[28rem] rounded-full bg-petrol/30 blur-3xl" />
        <Image
          src="/marca/atlas-simbolo-negativo-512.png"
          alt=""
          width={640}
          height={640}
          className="pointer-events-none absolute -bottom-24 -right-24 w-[34rem] max-w-none opacity-[0.07]"
        />

        <div className="relative">
          <Logo tema="escuro" />
        </div>

        <div className="relative max-w-md">
          <p className="text-4xl font-semibold leading-tight tracking-tight">
            Formação médica, organizada.
          </p>
          <div className="mt-5 h-px w-16 bg-gold" />
          <p className="mt-5 text-base leading-relaxed text-white/75">
            Escalas, folgas e avisos da residência em um só lugar, com o login de cada pessoa.
          </p>
        </div>

        <p className="relative text-xs uppercase tracking-[0.18em] text-white/50">
          Plataforma Integrada de Formação Médica
        </p>
      </aside>

      <main className="flex items-center justify-center px-6 py-10 sm:px-10">
        <div className="w-full max-w-md animate-entrada">
          <div className="mb-10 lg:hidden">
            <Logo comSubtitulo />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
