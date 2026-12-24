/**
 * Yang sudah pasti di Vercel, jadi tidak perlu diisi sendiri.
 * Harus di-import paling awal: AppModule memeriksa environment variable saat di-import, bukan saat aplikasi dibuat.
 */
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
if (host) process.env.FRONTEND_URL ||= `https://${host}`;
// Vercel menimpa X-Forwarded-For dengan alamat pengunjung yang sebenarnya.
process.env.TRUST_PROXY ||= '1';
