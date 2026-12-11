import { execFileSync } from "node:child_process";

/** Base séparée : les tests la vident, la base de développement n'est pas touchée. */
export const URL_TEST = "postgresql://flexipay:flexipay@127.0.0.1:5440/flexipay_test";

export default function preparer() {
  execFileSync("node_modules/.bin/prisma", ["migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: URL_TEST },
    stdio: "pipe",
  });
}
