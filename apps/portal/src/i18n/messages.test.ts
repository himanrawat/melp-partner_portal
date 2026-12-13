import { readFileSync } from "node:fs";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import en from "./messages/en.json";
import { routing } from "./routing";

type Tree = { [key: string]: string | Tree };

function keys(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([k, v]) =>
    typeof v === "string" ? [`${prefix}${k}`] : keys(v, `${prefix}${k}.`),
  );
}

function values(tree: Tree, prefix = ""): Record<string, string> {
  return Object.fromEntries(
    Object.entries(tree).flatMap(([k, v]) =>
      typeof v === "string" ? [[`${prefix}${k}`, v]] : Object.entries(values(v, `${prefix}${k}.`)),
    ),
  );
}

function argumentsOf(message: string): string[] {
  return [...message.matchAll(/\{([A-Za-z][\w]*)(?:,|\})/g)].map((match) => match[1]!).sort();
}

const load = (locale: string): Tree =>
  JSON.parse(readFileSync(new URL(`./messages/${locale}.json`, import.meta.url), "utf8"));

describe("message files", () => {
  const english = keys(load("en")).sort();

  it.each(routing.locales)("%s has exactly the English keys", (locale) => {
    expect(keys(load(locale)).sort()).toEqual(english);
  });

  it.each(routing.locales.filter((locale) => locale !== "en"))(
    "%s is translated and keeps interpolation arguments",
    (locale) => {
      const source = values(load("en"));
      const translated = values(load(locale));
      const unchanged = Object.keys(source).filter((key) => source[key] === translated[key]);
      // Brand and provider names may stay in English; an accidentally copied catalog cannot.
      expect(unchanged.length).toBeLessThan(20);
      for (const key of Object.keys(source)) {
        expect(argumentsOf(translated[key]!)).toEqual(argumentsOf(source[key]!));
      }
    },
  );

  it.each(routing.locales)("%s formats plural and named messages", (locale) => {
    const t = createTranslator({ locale, messages: load(locale) as typeof en });
    expect(t("Home.sectionCount", { count: 1 })).toBeTruthy();
    expect(t("Home.sectionCount", { count: 2 })).toBeTruthy();
    expect(t("SelectAccount.intro", { count: 1 })).toBeTruthy();
    expect(t("SelectAccount.intro", { count: 2 })).toBeTruthy();
    expect(t("Home.context", { org: "Acme", role: "Sales" })).toContain("Acme");
  });
});
