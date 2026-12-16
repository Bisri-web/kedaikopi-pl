/**
 * Memeriksa seluruh konfigurasi produk terhadap model fitur.
 * Keluar dengan kode 1 bila ada konfigurasi tidak valid (FR-CFG-01).
 */
import fs from 'node:fs';
import path from 'node:path';
import { ConfigError, REPO_ROOT, loadRuntimeConfig } from '../src/core/config.mjs';

const productsDir = path.join(REPO_ROOT, 'config', 'products');
const files = process.argv.slice(2).length > 0
  ? process.argv.slice(2).map((f) => path.resolve(process.cwd(), f))
  : fs.readdirSync(productsDir).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(productsDir, f));

let failed = 0;
for (const file of files) {
  const label = path.basename(file);
  try {
    const runtime = loadRuntimeConfig({ rootDir: REPO_ROOT, configPath: file });
    console.log(`VALID   ${label.padEnd(18)} produk=${runtime.product.padEnd(9)} fitur=${runtime.featureList.length} nama=${runtime.name}`);
    for (const f of runtime.featureCatalog.filter((x) => x.enabled)) {
      console.log(`          - ${f.key.padEnd(22)} ${f.requirements.join(', ')}`);
    }
  } catch (err) {
    failed += 1;
    if (err instanceof ConfigError) {
      console.log(`INVALID ${label}`);
      for (const e of err.errors) console.log(`          [${e.code}] ${e.message}`);
    } else {
      console.log(`ERROR   ${label}: ${err.message}`);
    }
  }
}

if (files.length === 0) {
  console.error('Tidak ada file konfigurasi yang diperiksa.');
  process.exit(1);
}
if (failed > 0) {
  console.error(`\n${failed} dari ${files.length} konfigurasi TIDAK VALID.`);
  process.exit(1);
}
console.log(`\nSemua ${files.length} konfigurasi valid terhadap model fitur.`);
