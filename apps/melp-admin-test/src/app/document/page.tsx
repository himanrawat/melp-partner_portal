import { readFile } from "node:fs/promises";
import path from "node:path";
import { Marked } from "marked";

export const dynamic = "force-dynamic";

/** The staff API guide lives in docs/ (it outlives this test app); read it on each request so edits show at once. */
const DOC_PATH = path.join(process.cwd(), "../../docs/STAFF_API.md");

/** Repository-relative links (ADRs, the OpenAPI file) don't resolve here: show their target instead of a broken link. */
const markdown = new Marked({
  renderer: {
    link({ href, tokens }) {
      const text = this.parser.parseInline(tokens);
      if (/^https?:\/\//.test(href) || href.startsWith("#")) return `<a href="${href}">${text}</a>`;
      return `${text} <span class="muted">(${href})</span>`;
    },
  },
});

export default async function DocumentPage() {
  let source: string;
  try {
    source = await readFile(DOC_PATH, "utf8");
  } catch {
    return <p className="error-box">docs/STAFF_API.md could not be read.</p>;
  }
  const html = await markdown.parse(source);
  // Our own repository file, not user input.
  return <article className="doc" dangerouslySetInnerHTML={{ __html: html }} />;
}
