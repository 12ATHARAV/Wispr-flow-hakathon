import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));

await build({
  entryPoints: [path.join(here, "src/index.ts")],
  outfile: path.join(here, "dist/index.js"),
  platform: "node",
  format: "esm",
  target: "node22",
  bundle: true,
  sourcemap: true,
  external: ["fastify", "@fastify/static", "@fastify/rate-limit", "@google/genai", "zod"],
  logLevel: "info",
});
