export default function Carregando() {
  return (
    <div role="status" aria-live="polite" className="animate-pulse">
      <div className="h-8 w-48 rounded-md bg-line" />
      <div className="mt-3 h-4 w-80 max-w-full rounded-md bg-line" />
      <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div className="h-28 rounded-lg bg-line" />
        <div className="h-28 rounded-lg bg-line" />
        <div className="h-28 rounded-lg bg-line" />
      </div>
      <span className="sr-only">Carregando...</span>
    </div>
  );
}
