export function BarreProgression({ pourcentage, libelle }: { pourcentage: number; libelle: string }) {
  const valeur = Math.min(100, Math.max(0, pourcentage));
  return (
    <div
      role="progressbar"
      aria-label={libelle}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={valeur}
      className="h-3 w-full overflow-hidden rounded-full bg-white/15"
    >
      <div
        className="h-full rounded-full bg-orange transition-[width] duration-500"
        style={{ width: `${valeur}%` }}
      />
    </div>
  );
}
