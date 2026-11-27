import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variante = "principal" | "secondaire" | "discret";

const styles: Record<Variante, string> = {
  // Texte violet foncé sur orange : contraste 5,16 (le blanc n'atteint que 3,09).
  principal: "bg-orange text-fond hover:bg-orange-clair active:bg-orange-fonce",
  secondaire: "bg-lavande text-fond hover:bg-white active:bg-lavande/80",
  discret: "bg-transparent text-lavande ring-1 ring-inset ring-lavande/40 hover:bg-surface-haute",
};

type BoutonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante;
  pleineLargeur?: boolean;
};

export function Bouton({
  variante = "principal",
  pleineLargeur = false,
  className = "",
  ...props
}: BoutonProps) {
  return (
    <button
      {...props}
      className={[
        "inline-flex min-h-12 items-center justify-center rounded-xl px-5 text-base font-semibold",
        "transition-colors disabled:cursor-not-allowed disabled:opacity-60",
        styles[variante],
        pleineLargeur ? "w-full" : "",
        className,
      ].join(" ")}
    />
  );
}

export function Carte({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl bg-surface p-5 sm:p-6 ${className}`}>{children}</section>;
}

/** Message d'état : toujours un texte, jamais la couleur seule. */
export function Alerte({
  type,
  children,
}: {
  type: "erreur" | "succes";
  children: ReactNode;
}) {
  const couleur = type === "erreur" ? "text-erreur" : "text-succes";
  const icone = type === "erreur" ? "✕" : "✓";
  return (
    <p role={type === "erreur" ? "alert" : "status"} className={`flex gap-2 text-sm ${couleur}`}>
      <span aria-hidden="true">{icone}</span>
      <span>{children}</span>
    </p>
  );
}
