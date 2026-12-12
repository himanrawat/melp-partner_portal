/**
 * Copies text to the clipboard. Resolves false when the browser refuses
 * (no permission, an insecure page, no Clipboard API), so the caller can
 * say so and offer the text to copy by hand.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || navigator.clipboard === undefined) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
