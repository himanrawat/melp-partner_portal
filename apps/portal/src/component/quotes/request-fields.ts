import { QuoteFieldSchemas, QuoteRequestSchema, type QuoteRequest, type RequestOptions } from "@melp/contracts/draft";

/** One product line as typed; `key` is a stable identity for the row, not sent. */
export type LineValues = Readonly<{ key: string; productId: string; quantity: string; termMonths: string }>;

export type RequestValues = Readonly<{
  customerKind: "existing" | "new";
  customerId: string;
  company: string;
  country: string;
  dealId: string;
  lines: readonly LineValues[];
  startOn: string;
  note: string;
}>;

/** `unavailable`: a choice (kept in a draft) that the API no longer offers. */
export type FieldError = "required" | "invalid" | "duplicate" | "unavailable";
/** Errors by field id: top-level names, and `line:<key>:<field>` for a line. */
export type RequestErrors = Readonly<Record<string, FieldError>>;

export const lineField = (key: string, field: "productId" | "quantity" | "termMonths") => `line:${key}:${field}`;

export function emptyLine(key: string): LineValues {
  return { key, productId: "", quantity: "", termMonths: "" };
}

export function emptyRequest(firstLineKey: string, hasCustomers: boolean): RequestValues {
  return {
    customerKind: hasCustomers ? "existing" : "new",
    customerId: "",
    company: "",
    country: "",
    dealId: "",
    lines: [emptyLine(firstLineKey)],
    startOn: "",
    note: "",
  };
}

const WHOLE_NUMBER = /^\d+$/;
const whole = (raw: string) => (WHOLE_NUMBER.test(raw.trim()) ? Number(raw.trim()) : Number.NaN);

/** `offered`: a choice from the API's options; a value it no longer offers is "unavailable", not "invalid". */
type Check = Readonly<{
  id: string;
  raw: string;
  schema: { safeParse: (v: unknown) => { success: boolean } };
  parse?: (raw: string) => unknown;
  optional?: boolean;
  offered?: boolean;
}>;

/** A field that must name one of the API's current options. */
const oneOf = (ids: readonly Readonly<{ id: string }>[]) => ({
  safeParse: (v: unknown) => ({ success: ids.some((o) => o.id === v) }),
});

function checksFor(values: RequestValues, options: RequestOptions): readonly Check[] {
  const customer: Check[] =
    values.customerKind === "existing"
      ? [{ id: "customerId", raw: values.customerId, schema: oneOf(options.customers), offered: true }]
      : [
          { id: "company", raw: values.company, schema: QuoteFieldSchemas.company },
          { id: "country", raw: values.country, schema: QuoteFieldSchemas.country },
        ];
  const lines = values.lines.flatMap((line): Check[] => {
    const product = options.products.find((p) => p.id === line.productId);
    // a term must be one the chosen product is sold on
    const term = {
      safeParse: (v: unknown) => ({
        success:
          QuoteFieldSchemas.termMonths.safeParse(v).success &&
          (product === undefined || (typeof v === "number" && product.termsMonths.includes(v))),
      }),
    };
    return [
      {
        id: lineField(line.key, "productId"),
        raw: line.productId,
        schema: { safeParse: (v: unknown) => ({ success: options.products.some((p) => p.id === v) }) },
        offered: true,
      },
      { id: lineField(line.key, "quantity"), raw: line.quantity, schema: QuoteFieldSchemas.quantity, parse: whole },
      { id: lineField(line.key, "termMonths"), raw: line.termMonths, schema: term, parse: whole },
    ];
  });
  return [
    ...customer,
    { id: "dealId", raw: values.dealId, schema: oneOf(options.deals), optional: true, offered: true },
    ...lines,
    { id: "startOn", raw: values.startOn, schema: QuoteFieldSchemas.startOn },
    { id: "note", raw: values.note, schema: QuoteFieldSchemas.note, optional: true },
  ];
}

/** Errors for the form, checked with the contract's own field schemas and the API's options. */
export function validate(values: RequestValues, options: RequestOptions): RequestErrors {
  const errors: Record<string, FieldError> = {};
  for (const check of checksFor(values, options)) {
    const raw = check.raw.trim();
    if (raw === "") {
      if (!check.optional) errors[check.id] = "required";
      continue;
    }
    const value = check.parse ? check.parse(raw) : raw;
    if (!check.schema.safeParse(value).success) errors[check.id] = check.offered ? "unavailable" : "invalid";
  }
  // one line per product, as the contract requires: the later line says so
  const seen = new Set<string>();
  for (const line of values.lines) {
    if (line.productId !== "" && seen.has(line.productId)) errors[lineField(line.key, "productId")] = "duplicate";
    seen.add(line.productId);
  }
  return errors;
}

/** The request for a complete form, or null while anything is missing or invalid. */
export function toRequest(values: RequestValues, options: RequestOptions): QuoteRequest | null {
  if (Object.keys(validate(values, options)).length > 0) return null;
  const customer =
    values.customerKind === "existing"
      ? { kind: "existing", customerId: values.customerId }
      : { kind: "new", company: values.company.trim(), country: values.country };
  const note = values.note.trim();
  const result = QuoteRequestSchema.safeParse({
    customer,
    dealId: values.dealId === "" ? null : values.dealId,
    lines: values.lines.map((l) => ({
      productId: l.productId,
      quantity: whole(l.quantity),
      termMonths: whole(l.termMonths),
    })),
    startOn: values.startOn,
    note: note === "" ? null : note,
  });
  return result.success ? result.data : null;
}
