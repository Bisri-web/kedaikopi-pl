import http from 'node:http';
import { createApp } from './app.mjs';
import { ConfigError, REPO_ROOT } from './core/config.mjs';

async function main() {
  let app;
  try {
    app = await createApp({ rootDir: REPO_ROOT, env: process.env });
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error('[KONFIGURASI TIDAK VALID] Produk tidak dapat dijalankan:');
      console.error(err.message);
      for (const e of err.errors) console.error(`  kode: ${e.code}${e.constraint ? ` (${e.constraint})` : ''}`);
      process.exit(1);
    }
    throw err;
  }

  const { handler, ctx } = app;
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  const server = http.createServer(handler);

  server.listen(port, host, () => {
    console.log(`[${ctx.config.name}] berjalan di http://localhost:${port}`);
    console.log(`  Konfigurasi : ${ctx.config.configPath}`);
    console.log(`  Fitur aktif : ${ctx.config.featureList.length} fitur`);
    console.log(`  Modul dimuat: ${ctx.loadedModules.length ? ctx.loadedModules.join(', ') : '(hanya inti)'}`);
    console.log(`  Data        : ${ctx.dataFile}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
