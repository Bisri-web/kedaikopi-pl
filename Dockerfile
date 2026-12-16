# Dockerfile KedaiKopi PL — satu basis kode, produk dipilih lewat PRODUCT_CONFIG / PRODUCT.
# Tidak ada dependensi npm sehingga tidak perlu tahap "npm install".
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0

WORKDIR /app

# Salin hanya berkas yang dibutuhkan untuk menjalankan aplikasi (tanpa test/docs).
COPY package.json ./
COPY src ./src
COPY config ./config
COPY public ./public
COPY scripts ./scripts

# Folder data harus dapat ditulis oleh pengguna non-root "node".
RUN mkdir -p /app/data && chown -R node:node /app

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/healthz').then((r) => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1));"

CMD ["node", "src/server.mjs"]
