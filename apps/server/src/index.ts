import { buildApp } from "./app";
import { loadConfig } from "./config";

async function main(): Promise<void> {
  const config = loadConfig();
  const app = await buildApp({ config, logger: true });

  app.log.info(
    {
      llm_mode: config.llmMode,
      requested_llm_mode: config.requestedLlmMode,
      gemini_key_present: config.geminiApiKey.length > 0,
      model: config.llmMode === "gemini" ? config.geminiModel : null,
      data_dir: config.dataDir,
      web_dist: config.webDist,
      version: config.version,
    },
    "KaagazBolo server starting",
  );

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, "shutting down");
    try {
      await app.close();
      process.exit(0);
    } catch (err) {
      app.log.error({ err_message: err instanceof Error ? err.message : "unknown" }, "error during shutdown");
      process.exit(1);
    }
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ port: config.port, host: config.host });
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : "unknown error";
  const key = (process.env.GEMINI_API_KEY ?? "").trim();
  console.error(JSON.stringify({ level: 50, msg: "fatal startup error", err_message: key ? message.split(key).join("[REDACTED]") : message }));
  process.exit(1);
});
