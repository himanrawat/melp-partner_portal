import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { routing } from "./routing";

type Tree = { [key: string]: string | Tree };

function keys(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([k, v]) => (typeof v === "string" ? [`${prefix}${k}`] : keys(v, `${prefix}${k}.`)));
}

const load = (locale: string): Tree => JSON.parse(readFileSync(new URL(`./messages/${locale}.json`, import.meta.url), "utf8"));

describe("message files", () => {
  const english = keys(load("en")).sort();

  it.each(routing.locales)("%s has exactly the English keys", (locale) => {
    expect(keys(load(locale)).sort()).toEqual(english);
  });
});
