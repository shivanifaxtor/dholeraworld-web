import { z } from "zod";

/**
 * Data-layer settings, from the environment. See .env.example.
 * DATA_SOURCE=json reads the files under data-src/ and src/data/generated/.
 * DATA_SOURCE=api reads inventory from the ERP API and posts enquiries to it.
 */
const Env = z.object({
  DATA_SOURCE: z.enum(["json", "api"]).default("json"),
  API_BASE_URL: z.url().optional(),
  API_TOKEN: z.string().optional(),
  API_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
});

export type DataConfig = z.infer<typeof Env>;

export type EnvVars = Record<string, string | undefined>;

export function readDataConfig(env: EnvVars = process.env): DataConfig {
  const cfg = Env.parse({
    DATA_SOURCE: env.DATA_SOURCE || undefined,
    API_BASE_URL: env.API_BASE_URL || undefined,
    API_TOKEN: env.API_TOKEN || undefined,
    API_TIMEOUT_MS: env.API_TIMEOUT_MS || undefined,
  });
  if (cfg.DATA_SOURCE === "api" && !cfg.API_BASE_URL) {
    throw new Error("DATA_SOURCE=api needs API_BASE_URL");
  }
  return cfg;
}

const Mail = z.object({
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  SMTP_USER: z.string().min(1),
  SMTP_PASS: z.string().min(1),
  ENQUIRY_FROM: z.string().min(3),
  ENQUIRY_TO: z
    .string()
    .min(3)
    .transform((s) => s.split(",").map((a) => a.trim()).filter(Boolean)),
});

export type MailConfig = z.infer<typeof Mail>;

/** Whether enquiry email delivery is set up in the environment. */
export function isMailConfigured(env: EnvVars = process.env): boolean {
  return Mail.safeParse(env).success;
}

/** Email settings for enquiries; read only when an enquiry is sent. */
export function readMailConfig(env: EnvVars = process.env): MailConfig {
  const parsed = Mail.safeParse(env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Enquiry email is not configured: ${missing}`);
  }
  return parsed.data;
}
