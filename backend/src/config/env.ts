/**
 * Validasi environment variable saat aplikasi start.
 * Lebih baik server GAGAL start dengan pesan jelas daripada berjalan
 * dengan konfigurasi salah (misalnya JWT_SECRET kosong atau terlalu pendek).
 */
export function validateEnv(config: Record<string, unknown>) {
  const errors: string[] = [];

  if (!config.DATABASE_URL) errors.push('DATABASE_URL is required');

  const secret = typeof config.JWT_SECRET === 'string' ? config.JWT_SECRET : '';
  if (secret.length < 32) errors.push('JWT_SECRET is required, at least 32 random characters');

  // Unggahan dikunci di demo online, jadi layanan pembaca PDF tidak dipakai.
  const demo = config.DEMO_MODE === 'true';
  const readerSecret = typeof config.READER_SECRET === 'string' ? config.READER_SECRET : '';
  if (!demo && readerSecret.length < 32) errors.push('READER_SECRET is required, at least 32 random characters');

  if (config.NODE_ENV === 'production' && !config.FRONTEND_URL) {
    errors.push('FRONTEND_URL is required in production (used for CORS)');
  }

  if (config.ENCRYPTION_KEY && !/^[0-9a-f]{64}$/i.test(config.ENCRYPTION_KEY as string)) {
    errors.push('ENCRYPTION_KEY must be 64 hexadecimal characters (32 bytes)');
  }
  if (config.NODE_ENV === 'production' && !config.ENCRYPTION_KEY) {
    errors.push('ENCRYPTION_KEY is required in production (encrypts Gemini API keys)');
  }

  // Nilai yang salah ketik tidak boleh diam-diam mematikan rem pemakaian AI.
  if (config.AI_DAILY_LIMIT && !/^\d+$/.test(config.AI_DAILY_LIMIT as string)) {
    errors.push('AI_DAILY_LIMIT must be a whole number');
  }

  if (errors.length) {
    throw new Error(`Invalid .env configuration:\n- ${errors.join('\n- ')}`);
  }
  return config;
}
