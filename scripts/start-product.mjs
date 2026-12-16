/**
 * Menjalankan server untuk produk tertentu tanpa perlu mengatur environment
 * variable secara manual: `node scripts/start-product.mjs kopipro`.
 * Produk dipilih melalui PRODUCT, sehingga tetap satu basis kode yang sama.
 */
const product = (process.argv[2] || '').trim().toLowerCase();
const allowed = ['kopilite', 'kopipro', 'kopimax'];

if (!allowed.includes(product)) {
  console.error(`Produk tidak dikenal: "${product || '(kosong)'}". Pilih salah satu: ${allowed.join(', ')}`);
  process.exit(1);
}

process.env.PRODUCT = product;
delete process.env.PRODUCT_CONFIG;
await import('../src/server.mjs');
