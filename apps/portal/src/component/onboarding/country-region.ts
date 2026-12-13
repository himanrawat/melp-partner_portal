import { CountryRegionSchema } from "@melp/contracts/draft";
import type { z } from "zod";

type CountryRegion = z.infer<typeof CountryRegionSchema>;

/**
 * ISO 3166 country codes for the application's broad regions, following the
 * UN geoscheme. Countries the list leaves out get no suggestion: the person
 * picks the region themselves.
 */
const REGION_COUNTRIES: Readonly<Partial<Record<CountryRegion, readonly string[]>>> = {
  india: ["IN"],
  "united-states": ["US"],
  canada: ["CA"],
  "united-kingdom": ["GB"],
  europe: [
    "AT",
    "BE",
    "BG",
    "CH",
    "CY",
    "CZ",
    "DE",
    "DK",
    "EE",
    "ES",
    "FI",
    "FR",
    "GR",
    "HR",
    "HU",
    "IE",
    "IS",
    "IT",
    "LI",
    "LT",
    "LU",
    "LV",
    "MT",
    "NL",
    "NO",
    "PL",
    "PT",
    "RO",
    "RS",
    "SE",
    "SI",
    "SK",
    "UA",
  ],
  "middle-east-africa": [
    "AE",
    "BH",
    "DZ",
    "EG",
    "GH",
    "IL",
    "JO",
    "KE",
    "KW",
    "LB",
    "MA",
    "NG",
    "OM",
    "QA",
    "SA",
    "TN",
    "TR",
    "TZ",
    "UG",
    "ZA",
  ],
  "asia-pacific": [
    "AU",
    "BD",
    "CN",
    "HK",
    "ID",
    "JP",
    "KR",
    "LK",
    "MY",
    "NP",
    "NZ",
    "PH",
    "PK",
    "SG",
    "TH",
    "TW",
    "VN",
  ],
  "latin-america": ["AR", "BO", "BR", "CL", "CO", "CR", "DO", "EC", "GT", "MX", "PA", "PE", "PY", "UY", "VE"],
};

const REGION_BY_COUNTRY: ReadonlyMap<string, CountryRegion> = new Map(
  CountryRegionSchema.options.flatMap((region) =>
    (REGION_COUNTRIES[region] ?? []).map((code) => [code, region] as const),
  ),
);

/**
 * The application's region for the first language tag that names a country,
 * e.g. "en-GB" → "united-kingdom". A tag without a country ("en") says
 * nothing about where someone is, so it is skipped rather than guessed.
 */
export function regionFromLanguages(tags: readonly string[]): CountryRegion | null {
  for (const tag of tags) {
    let country: string | undefined;
    try {
      country = new Intl.Locale(tag).region;
    } catch {
      continue;
    }
    const region = country === undefined ? undefined : REGION_BY_COUNTRY.get(country);
    if (region) return region;
  }
  return null;
}
