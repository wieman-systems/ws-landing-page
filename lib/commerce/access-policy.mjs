// Public access-policy metadata only. Safe for page rendering or client imports;
// keep credentials and runtime/provider dependencies out of this module.
export const ORDER_ACCESS_DAYS = 90;
export const ORDER_COOKIE_MAX_AGE = ORDER_ACCESS_DAYS * 24 * 60 * 60;
