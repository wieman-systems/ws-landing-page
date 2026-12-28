import { listen } from "./lib/sentry.mjs";

listen(process.env.NEXT_PUBLIC_SENTRY_DSN, window);
