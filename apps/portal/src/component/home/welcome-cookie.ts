/** Cookie set once the first-run welcome has been seen; Home then opens straight to setup. */
export const WELCOMED_COOKIE = "melp-welcomed";
/** A year, as for the appearance cookies: long enough that the welcome is a one-time screen. */
const WELCOMED_MAX_AGE = 60 * 60 * 24 * 365;

/** Browser only: remembers that the welcome was seen. */
export function rememberWelcomed(): void {
  document.cookie = `${WELCOMED_COOKIE}=1; path=/; max-age=${WELCOMED_MAX_AGE}; samesite=lax`;
}
