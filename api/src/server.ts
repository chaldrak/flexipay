import { creerApp } from "./app.ts";
import { lireConfig } from "./config.ts";
import { creerBase } from "./db.ts";

const config = lireConfig();
const base = creerBase(config.DATABASE_URL);
const app = creerApp(
  { verifierBase: () => base.$queryRaw`SELECT 1`, comptes: { base, origine: config.APP_ORIGIN } },
  { logger: true },
);

app.addHook("onClose", () => base.$disconnect());

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void app.close());
}

await app.listen({ port: config.PORT, host: config.HOST });
