# syntax=docker/dockerfile:1
#
# Website KOMIT — aplikasi Next.js (website/app)
#
# PENTING: konteks build adalah folder `website/`, BUKAN `website/app/`.
# Aplikasi ini mengimpor dari `website/shared/` lewat `experimental.externalDir`,
# sehingga membangun dari dalam app/ akan gagal menemukan berkas bersamanya.
#
#   docker build -f Dockerfile -t komit-web:latest .
#
# Landing page (website/landing) TIDAK dikontainerkan: ia `output: 'export'`,
# menghasilkan berkas statis murni yang lebih tepat disajikan langsung oleh
# Nginx tanpa proses Node sama sekali.

# ──────────────────────────────────────────────────────────────────────────
# Tahap 1 — dependensi workspace
# ──────────────────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS deps
WORKDIR /repo

# Manifes seluruh workspace disalin lebih dulu supaya lapisan dependensi
# hanya dibangun ulang ketika dependensinya benar-benar berubah.
COPY package.json package-lock.json ./
COPY app/package.json ./app/
COPY landing/package.json ./landing/

RUN npm ci

# ──────────────────────────────────────────────────────────────────────────
# Tahap 2 — build
# ──────────────────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS build
WORKDIR /repo

# Alamat API ditanam saat build karena NEXT_PUBLIC_* di-inline ke bundel
# klien. Mengubahnya menuntut build ulang, bukan sekadar restart kontainer.
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /repo/node_modules ./node_modules
COPY . .

RUN npm run build:app

# ──────────────────────────────────────────────────────────────────────────
# Tahap 3 — runtime
# ──────────────────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS runtime
WORKDIR /repo

RUN apt-get update \
 && apt-get install -y --no-install-recommends dumb-init \
 && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1

# Keluaran standalone sudah memuat node_modules seperlunya. Aset statis dan
# public TIDAK ikut di dalamnya dan harus disalin terpisah — ini kelalaian
# yang paling sering membuat halaman tampil tanpa CSS.
COPY --from=build --chown=node:node /repo/app/.next/standalone ./
COPY --from=build --chown=node:node /repo/app/.next/static ./app/.next/static

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "require('http').get({host:'127.0.0.1',port:process.env.PORT||3000,path:'/marketplace',timeout:4000},r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "app/server.js"]
