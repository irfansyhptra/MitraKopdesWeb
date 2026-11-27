import path from 'node:path';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Mengemas server Next beserta hanya dependensi yang benar-benar dipakainya
  // ke .next/standalone. Tanpa ini image runtime harus memuat seluruh
  // node_modules — ratusan megabyte yang sebagian besar hanya dibutuhkan saat
  // build, bukan saat melayani permintaan.
  output: 'standalone',

  // Akar penelusuran berkas adalah website/, bukan website/app/, karena
  // aplikasi ini mengimpor dari ../shared. Tanpa ini Next menelusuri dari
  // folder app saja dan berkas bersama tidak ikut terkemas.
  outputFileTracingRoot: path.join(import.meta.dirname, '..'),

  // Izinkan impor modul TS dari ../shared (di luar folder app).
  // Pemeriksa berbasis API menghindari keluaran `tsc --showConfig` yang
  // terpotong ketika proses build berjalan di container CI.
  experimental: { externalDir: true, useTypeScriptCli: false },
};

export default nextConfig;
