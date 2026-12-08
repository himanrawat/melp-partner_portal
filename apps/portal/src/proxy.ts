import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

/** Locale detection: `/` and unprefixed paths redirect to `/{locale}/…`. */
export default createMiddleware(routing);

export const config = {
  // Skip API routes, the dev-only template previews, Next internals and files with an extension.
  matcher: ["/((?!api|templates|_next|_vercel|.*\\..*).*)"],
};
