import type { InputHTMLAttributes, ReactNode } from "react";

type ChampProps = {
  id: string;
  libelle: string;
  aide?: string;
  erreur?: string;
  /** Si fourni, remplace l'`<input>` (par exemple un `<textarea>`). */
  enfant?: ReactNode;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id">;

const styleControle =
  "mt-2 min-h-12 w-full rounded-xl bg-surface-haute px-4 py-3 text-base text-white " +
  "placeholder:text-white/60 ring-1 ring-inset ring-white/15 focus:ring-2 focus:ring-lavande";

export function Champ({ id, libelle, aide, erreur, enfant, ...input }: ChampProps) {
  const aideId = `${id}-aide`;
  const erreurId = `${id}-erreur`;
  const decrit = [aide ? aideId : null, erreur ? erreurId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div>
      <label htmlFor={id} className="block font-semibold">
        {libelle}
      </label>
      {enfant ?? (
        <input
          {...input}
          id={id}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={decrit}
          className={styleControle}
        />
      )}
      {aide && (
        <p id={aideId} className="mt-1 text-sm text-lavande">
          {aide}
        </p>
      )}
      {erreur && (
        <p id={erreurId} role="alert" className="mt-1 flex gap-2 text-sm text-erreur">
          <span aria-hidden="true">✕</span>
          <span>{erreur}</span>
        </p>
      )}
    </div>
  );
}

export { styleControle };
