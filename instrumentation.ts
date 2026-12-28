import type { Instrumentation } from "next";
import { monitor } from "./lib/sentry.mjs";

const report = monitor(process.env.SENTRY_DSN);

export const onRequestError: Instrumentation.onRequestError = async (error, _, context) => {
  await report(error, "server", context?.routeType, context?.routePath);
};
