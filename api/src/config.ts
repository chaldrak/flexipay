import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().default("127.0.0.1"),
  /** Adresse de l'application web : une signature faite pour un autre site est refusée. */
  APP_ORIGIN: z
    .url({ protocol: /^https?$/ })
    .default("http://localhost:5173")
    .transform((u) => new URL(u).origin),
  /** Nœud Sepolia lu par l'indexeur. Vide : l'indexeur est désactivé. */
  SEPOLIA_RPC_URL: z
    .union([z.literal("").transform(() => undefined), z.url({ protocol: /^https?$/ })])
    .optional(),
});

/** Lit et valide l'environnement. Échoue au démarrage avec le nom des variables fautives. */
export function lireConfig(env: NodeJS.ProcessEnv = process.env) {
  const resultat = schema.safeParse(env);
  if (!resultat.success) {
    // On n'affiche pas les valeurs : DATABASE_URL contient un mot de passe.
    const noms = resultat.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Configuration invalide : ${noms}`);
  }
  return resultat.data;
}
