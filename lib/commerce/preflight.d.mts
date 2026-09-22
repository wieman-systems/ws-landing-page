export type PreflightResult = {
  config: Record<string, boolean>;
  stripe: { activeTaxRegistrations: number } & Record<string, boolean | number>;
  database: { tablesChecked: number } & Record<string, boolean | number>;
  release: Record<string, boolean>;
  email: Record<string, boolean>;
  network: { requests: number; failedRequests: number; deadlineExceeded: boolean };
  configurationValid: boolean;
  allChecksPassed: boolean;
};
/** Read-only evidence, not payment processing, mail delivery, or legal-compliance proof. */
export function runPreflight(options?: {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  expectedWebhookSecretHash?: string;
  /** Can shorten, but never extend, the 5-second per-request / 30-second overall caps. */
  timeoutMs?: number;
}): Promise<PreflightResult>;
