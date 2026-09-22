import { createPreflightHandler } from '@/lib/commerce/preflight-access.mjs';
import { runPreflight } from '@/lib/commerce/preflight.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// GET is intentionally unsupported. The two-hour lease expires even if a
// deployment still contains its configuration. This route cannot enable sales,
// create orders, change credentials, send email, or call a chargeable AI model.
export const POST = createPreflightHandler({ env: process.env, run: runPreflight });
