import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/pulseops_lite'),
  CLIENT_ORIGIN: z
    .string()
    .min(1)
    .default('http://localhost:5173,http://127.0.0.1:5173'),
  JWT_SECRET: z.string().min(16).default('dev-only-secret-change-me-before-prod'),
  JWT_EXPIRES_IN: z.string().min(1).default('7d'),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(5000),
  SLOW_THRESHOLD_MS: z.coerce.number().int().min(100).max(30000).default(1500),
  MAX_RESPONSE_BYTES: z.coerce.number().int().min(1024).max(1000000).default(65536),
  CHECK_TICK_MS: z.coerce.number().int().min(1000).max(600000).default(15000),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('[env] Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.') || '(root)'}: ${issue.message}`);
  }
  throw new Error('Environment validation failed');
}

export const env = parsed.data;

if (
  env.NODE_ENV === 'production' &&
  (env.JWT_SECRET.startsWith('dev-only') || env.JWT_SECRET.length < 32)
) {
  throw new Error('JWT_SECRET must be a long random value (32+ chars) in production');
}

export const allowedOrigins = env.CLIENT_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
