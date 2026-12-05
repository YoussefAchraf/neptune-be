/**
 * LAYER    config
 * ROLE     The ONLY file in src/ that reads process.env (lint bans it everywhere else). Validates every
 *          variable with zod at boot and returns one typed, frozen IAppConfig. Invalid env = the process
 *          refuses to start with a readable list of the bad keys (fail fast), never a half-working server.
 * USED BY  server.ts and scripts/ (composition roots) - everything else receives config values through
 *          constructors / factory arguments.
 * RULES    One variable = one schema line with a safe default or none (required). Never put secret
 *          VALUES in error messages. Every variable read here is listed in .env.example and
 *          docs/configuration.md. Add a variable only when code uses it.
 */
import 'dotenv/config';
import { z } from 'zod';

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  REQUEST_BODY_LIMIT: z.string().default('100kb'),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  DATABASE_URL: z.string().url(),
  // Demo routes (GET /v1/hello) - on by default except in production.
  DEMO_ROUTES: booleanString.optional(),
  // Insert the demo users at boot (idempotent). Off unless explicitly true, in every environment.
  SEED_DEMO_DATA: booleanString.default(false),
  // Auth (task 002, ADR 0002 + 0008). The access-token secret signs JWTs; refresh tokens are opaque (no secret).
  JWT_ACCESS_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  // The path the BROWSER uses for /auth (the proxy strips /api server-side) - conventions.md section 5.
  REFRESH_COOKIE_PATH: z.string().startsWith('/').default('/api/v1/auth'),
  // Secure cookies (HTTPS only). Defaults to true in production.
  COOKIE_SECURE: booleanString.optional(),
  // Account emails (task 003). Links in emails point to the FRONTEND origin. Without SMTP_HOST, emails are not sent
  // (LogOnlyAccountMailer logs "email.not_sent"): fine for tests and first deploys, never for real users.
  OPEN_METEO_BASE_URL: z.url({ protocol: /^https?$/ }).default('https://api.open-meteo.com'),
  OPEN_METEO_MARINE_BASE_URL: z.url({ protocol: /^https?$/ }).default('https://marine-api.open-meteo.com'),
  APP_BASE_URL: z.string().url().default('http://localhost:3000'),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  // true = implicit TLS (port 465); false = STARTTLS upgrade when the server offers it (587, Brevo).
  SMTP_SECURE: booleanString.default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().min(3).default('Neptune <no-reply@neptune.local>'),
  // Express 'trust proxy': false, true, or a hop count. Needed for the client IP behind Render (rate limits).
  // In-app assistant (task 020). Without ASSISTANT_API_KEY the assistant is off (GET /v1/assistant -> enabled false).
  ASSISTANT_API_KEY: z.string().min(10).optional(),
  ASSISTANT_MODEL: z.string().regex(/^[a-z0-9.-]{3,60}$/).default('gemini-3.5-flash-lite'),
  ASSISTANT_BASE_URL: z.url({ protocol: /^https?$/ }).default('https://generativelanguage.googleapis.com'),
  // Health check-ins (task 009, Q-008): off unless explicitly true. Stays false in production until the DPIA review.
  HEALTH_FEATURES_ENABLED: booleanString.default(false),
  // Bearer token of POST /v1/internal/jobs/daily (task 009). Unset = the route answers 401 (fail closed).
  JOBS_TOKEN: z.string().min(32).optional(),
  // Billing (task 012). Without STRIPE_SECRET_KEY the FakeBillingGateway is used (local flow, no payment).
  // Price ids are created by the owner in Stripe; the code stores no price.
  STRIPE_SECRET_KEY: z.string().regex(/^(sk|rk)_(test|live)_/).optional(),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_').optional(),
  STRIPE_PRICE_PRO: z.string().startsWith('price_').optional(),
  STRIPE_PRICE_ENTERPRISE: z.string().startsWith('price_').optional(),
  // Pollution photos (task 015, ADR 0010): total bytes of session_photos may not exceed this budget (Neon free).
  PHOTO_STORAGE_BUDGET_MB: z.coerce.number().int().min(1).max(10000).default(150),
  TRUST_PROXY: z.union([z.enum(['true', 'false']).transform((v) => v === 'true'), z.coerce.number().int().min(0).max(5)]).default(false),
});

/** Placeholder secrets shipped in .env.example: refused in production (tf-render copies the .env file). */
const PLACEHOLDER_SECRET = /change-?me/i;

export interface IAppConfig {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly port: number;
  readonly logLevel: string;
  readonly requestBodyLimit: string;
  readonly corsOrigins: string[];
  readonly databaseUrl: string;
  readonly demoRoutes: boolean;
  readonly seedDemoData: boolean;
  readonly auth: {
    readonly accessTokenSecret: string;
    readonly accessTokenTtlSeconds: number;
    readonly refreshTokenTtlDays: number;
    readonly refreshCookiePath: string;
    readonly cookieSecure: boolean;
  };
  readonly forecast: { readonly weatherBaseUrl: string; readonly marineBaseUrl: string };
  readonly trustProxy: boolean | number;
  readonly features: { readonly health: boolean };
  /** Photo storage budget in bytes (ADR 0010). */
  readonly photoBudgetBytes: number;
  /** null = the daily jobs route refuses every call. */
  readonly jobsToken: string | null;
  /** null = no API key: the assistant is switched off. */
  readonly assistant: { readonly apiKey: string; readonly model: string; readonly baseUrl: string } | null;
  /** null = no STRIPE_SECRET_KEY: the fake billing gateway runs (no payment). */
  readonly stripe: { readonly secretKey: string; readonly webhookSecret: string; readonly prices: { readonly pro: string; readonly enterprise: string } } | null;
  readonly mail: {
    readonly appBaseUrl: string;
    readonly from: string;
    /** null = SMTP not configured: emails are logged as not sent. */
    readonly smtp: { readonly host: string; readonly port: number; readonly secure: boolean; readonly user?: string; readonly password?: string } | null;
  };
}

export function loadConfig(source: Record<string, string | undefined> = process.env): IAppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const keys = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment configuration:\n- ${keys.join('\n- ')}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === 'production' && env.JOBS_TOKEN && PLACEHOLDER_SECRET.test(env.JOBS_TOKEN)) {
    throw new Error('Invalid environment configuration:\n- JOBS_TOKEN: placeholder value refused in production');
  }
  if (env.STRIPE_SECRET_KEY && !(env.STRIPE_WEBHOOK_SECRET && env.STRIPE_PRICE_PRO && env.STRIPE_PRICE_ENTERPRISE)) {
    throw new Error('Invalid environment configuration:\n- STRIPE_SECRET_KEY: needs STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_PRO and STRIPE_PRICE_ENTERPRISE');
  }
  if (env.NODE_ENV === 'production' && PLACEHOLDER_SECRET.test(env.JWT_ACCESS_SECRET)) {
    throw new Error('Invalid environment configuration:\n- JWT_ACCESS_SECRET: placeholder value refused in production');
  }
  return Object.freeze({
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    requestBodyLimit: env.REQUEST_BODY_LIMIT,
    corsOrigins: env.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean),
    databaseUrl: env.DATABASE_URL,
    demoRoutes: env.DEMO_ROUTES ?? env.NODE_ENV !== 'production',
    seedDemoData: env.SEED_DEMO_DATA,
    auth: Object.freeze({
      accessTokenSecret: env.JWT_ACCESS_SECRET,
      accessTokenTtlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
      refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
      refreshCookiePath: env.REFRESH_COOKIE_PATH,
      cookieSecure: env.COOKIE_SECURE ?? env.NODE_ENV === 'production',
    }),
    trustProxy: env.TRUST_PROXY,
    features: Object.freeze({ health: env.HEALTH_FEATURES_ENABLED }),
    photoBudgetBytes: env.PHOTO_STORAGE_BUDGET_MB * 1024 * 1024,
    jobsToken: env.JOBS_TOKEN ?? null,
    assistant: env.ASSISTANT_API_KEY
      ? Object.freeze({ apiKey: env.ASSISTANT_API_KEY, model: env.ASSISTANT_MODEL, baseUrl: env.ASSISTANT_BASE_URL.replace(/\/+$/, '') })
      : null,
    stripe:
      env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && env.STRIPE_PRICE_PRO && env.STRIPE_PRICE_ENTERPRISE
        ? Object.freeze({ secretKey: env.STRIPE_SECRET_KEY, webhookSecret: env.STRIPE_WEBHOOK_SECRET, prices: Object.freeze({ pro: env.STRIPE_PRICE_PRO, enterprise: env.STRIPE_PRICE_ENTERPRISE }) })
        : null,
    forecast: Object.freeze({ weatherBaseUrl: env.OPEN_METEO_BASE_URL, marineBaseUrl: env.OPEN_METEO_MARINE_BASE_URL }),
    mail: Object.freeze({
      appBaseUrl: env.APP_BASE_URL.replace(/\/+$/, ''),
      from: env.MAIL_FROM,
      smtp: env.SMTP_HOST
        ? Object.freeze({ host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_SECURE, user: env.SMTP_USER, password: env.SMTP_PASSWORD })
        : null,
    }),
  });
}
