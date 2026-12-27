import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGIN: z.string().default('*'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  ADMIN_EMAIL: z.string().email().default('admin@krikbuzz.live'),
  ADMIN_PASSWORD: z.string().min(6).default('ChangeMeAdmin123!'),
  ADMIN_NAME: z.string().default('Match Admin'),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(500).max(3000).default(2500),
  SIMULATOR_AUTO_START: z
    .string()
    .default('true')
    .transform((v) => v.toLowerCase() !== 'false' && v !== '0'),
  LLM_PROVIDER: z.string().default('gemini'),
  LLM_API_KEY: z.string().default(''),
  LLM_MODEL: z.string().default('gemini-2.5-flash'),
  LLM_BASE_URL: z.string().default('https://generativelanguage.googleapis.com/v1beta/openai'),
  LLM_RPM_CAP: z.coerce.number().int().min(1).max(300).default(15),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(500).max(15000).default(4000)
});

const parsed = envSchema.safeParse({
  ...process.env,
  // Safe placeholders ONLY during NODE_ENV=test so pure unit tests don't need a live .env
  ...(process.env.NODE_ENV === 'test' && !process.env.JWT_SECRET
    ? { JWT_SECRET: 'test-only-jwt-secret-at-least-32-chars' }
    : {}),
  ...(process.env.NODE_ENV === 'test' && !process.env.MONGODB_URI
    ? { MONGODB_URI: 'mongodb://127.0.0.1:27017/krikbuzz_test' }
    : {})
});

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = parsed.data;
