export function preflightAuthorized(input: { authorization?: string | null; env: Record<string, string | undefined>; now?: number }): boolean;
export function createPreflightHandler(input: {
  env: Record<string, string | undefined>;
  run: (input: { env: Record<string, string | undefined>; expectedWebhookSecretHash?: string }) => Promise<unknown>;
  now?: () => number;
}): (request: Request) => Promise<Response>;
