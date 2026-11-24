import { Logo } from "@/components/layout/logo";

export default function LayoutPublico({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="mb-8">
        <Logo comSubtitulo grande />
      </div>
      <div className="w-full max-w-md rounded-lg border border-line bg-surface p-6 sm:p-8">
        {children}
      </div>
    </main>
  );
}
