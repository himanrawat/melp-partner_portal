import "reflect-metadata";
import { Body, Controller, Get, type INestApplication, type LoggerService, Module, Param, Post } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { ErrorResponseSchema, OPENAPI_DOCUMENT } from "@melp/contracts";
import { z } from "zod";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../../app.module.js";
import { AUTH_POOL } from "../auth/auth.js";
import { AuthPoolLifecycle } from "../auth/auth.module.js";
import { Public } from "../auth/public.decorator.js";
import { Database, PG_POOL } from "../database/database.js";
import { ApiError } from "../errors/api-error.js";
import { ZodValidationPipe } from "../validation/zod-validation.pipe.js";
import { configureApp } from "./configure-app.js";

const EchoSchema = z.object({ name: z.string().min(1) });

@Public()
@Controller("test")
class TestController {
  @Get("conflict")
  conflict(): never {
    throw new ApiError("conflict", "Deal already decided.");
  }

  @Get("crash")
  crash(): never {
    // A multi-line message and a hostile name: neither may reach the logs.
    const error = new Error("connection to db-internal-host failed: password=secret\n    at password=secret");
    error.name = "password=secret";
    throw error;
  }

  @Get("reset/:token")
  reset(@Param("token") token: string) {
    return { received: token.length };
  }

  @Post("echo")
  echo(@Body(new ZodValidationPipe(EchoSchema)) body: z.infer<typeof EchoSchema>) {
    return body;
  }
}

@Module({ controllers: [TestController] })
class TestModule {}

/** Records everything the app logs, so tests can check what reaches the logs. */
class CapturingLogger implements LoggerService {
  readonly lines: string[] = [];
  private record(...args: unknown[]) {
    this.lines.push(JSON.stringify(args));
  }
  log = this.record.bind(this);
  error = this.record.bind(this);
  warn = this.record.bind(this);
  debug = this.record.bind(this);
  verbose = this.record.bind(this);
  fatal = this.record.bind(this);
}

let app: INestApplication;
let base: string;
const logs = new CapturingLogger();

/** Waits for the access-log line, written when the response finishes. */
const logsFor = async (requestId: string) => {
  await new Promise((resolve) => setTimeout(resolve, 20));
  return logs.lines.filter((line) => line.includes(requestId)).join("\n");
};

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "postgresql://unused@localhost/unused";
  process.env.AUTH_DATABASE_URL = "postgresql://unused@localhost/unused";
  process.env.BETTER_AUTH_SECRET = "unit-test-secret-at-least-32-characters";
  // Unit tests run without PostgreSQL; database behaviour is covered by
  // database.integration.test.ts against a real, migrated database.
  const moduleRef = await Test.createTestingModule({ imports: [AppModule, TestModule] })
    .overrideProvider(PG_POOL)
    .useValue({})
    .overrideProvider(Database)
    .useValue({ ping: async () => true })
    .overrideProvider(AUTH_POOL)
    .useValue({})
    .overrideProvider(AuthPoolLifecycle)
    .useValue({})
    .compile();
  app = moduleRef.createNestApplication({ logger: logs });
  configureApp(app);
  await app.listen(0);
  base = await app.getUrl();
});

afterAll(async () => {
  await app.close();
});

describe("health", () => {
  it("reports live and ready", async () => {
    const live = await fetch(`${base}/health/live`);
    expect(live.status).toBe(200);
    const ready = await fetch(`${base}/health/ready`);
    expect(await ready.json()).toEqual({ status: "ok", checks: { database: "ok" } });
  });
});

describe("published API contract", () => {
  it("serves the versioned OpenAPI document without a session", async () => {
    const res = await fetch(`${base}/openapi.json`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(OPENAPI_DOCUMENT);
  });
});

describe("request IDs", () => {
  it("generates one when none is sent", async () => {
    const res = await fetch(`${base}/health/live`);
    expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("keeps a well-formed incoming ID", async () => {
    const res = await fetch(`${base}/health/live`, { headers: { "x-request-id": "portal-abc.123" } });
    expect(res.headers.get("x-request-id")).toBe("portal-abc.123");
  });

  it("replaces a malformed incoming ID", async () => {
    const res = await fetch(`${base}/health/live`, { headers: { "x-request-id": "bad id; drop" } });
    expect(res.headers.get("x-request-id")).not.toContain("bad");
  });
});

describe("errors", () => {
  it("maps an ApiError to its status and stable code", async () => {
    const res = await fetch(`${base}/test/conflict`, { headers: { "x-request-id": "req-1" } });
    expect(res.status).toBe(409);
    const body = ErrorResponseSchema.parse(await res.json());
    expect(body.error).toEqual({ code: "conflict", message: "Deal already decided.", requestId: "req-1" });
  });

  it("hides internal details of unexpected errors from the client and the logs", async () => {
    const res = await fetch(`${base}/test/crash`, { headers: { "x-request-id": "crash-1" } });
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain("secret");
    expect(text).not.toContain("db-internal-host");
    expect(ErrorResponseSchema.parse(JSON.parse(text)).error.code).toBe("internal_error");

    const logged = await logsFor("crash-1");
    expect(logged).toContain("Unhandled request failure");
    expect(logged).toContain('"errorType":"Error"');
    expect(logged).not.toContain("secret");
    expect(logged).not.toContain("db-internal-host");
  });

  it("answers unknown routes with not_found", async () => {
    const res = await fetch(`${base}/nope`);
    expect(res.status).toBe(404);
    expect(ErrorResponseSchema.parse(await res.json()).error.code).toBe("not_found");
  });
});

describe("access log", () => {
  it("logs the route template, never the real path", async () => {
    await fetch(`${base}/test/reset/tok-SECRET-123`, { headers: { "x-request-id": "path-1" } });
    const logged = await logsFor("path-1");
    expect(logged).toContain('"path":"/test/reset/:token"');
    expect(logged).not.toContain("SECRET");
  });

  it("logs unmatched routes without their path", async () => {
    await fetch(`${base}/no/such/SECRET-path`, { headers: { "x-request-id": "path-2" } });
    const logged = await logsFor("path-2");
    expect(logged).toContain('"path":"<unmatched>"');
    expect(logged).not.toContain("SECRET");
  });

  it("logs controller-prefixed routes in full", async () => {
    await fetch(`${base}/health/live`, { headers: { "x-request-id": "path-3" } });
    expect(await logsFor("path-3")).toContain('"path":"/health/live"');
  });
});

describe("validation", () => {
  it("rejects an invalid body with field details", async () => {
    const res = await fetch(`${base}/test/echo`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "" }),
    });
    expect(res.status).toBe(400);
    const body = ErrorResponseSchema.parse(await res.json());
    expect(body.error.code).toBe("validation_failed");
    expect(body.error.details?.[0]?.path).toBe("name");
  });

  it("passes a valid body through", async () => {
    const res = await fetch(`${base}/test/echo`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Acme" }),
    });
    expect(await res.json()).toEqual({ name: "Acme" });
  });
});
