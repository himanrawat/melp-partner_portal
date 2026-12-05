import { ConsoleLogger, type LoggerService } from "@nestjs/common";
import type { AppConfig } from "../config/config.js";

/** Structured JSON logs in production; readable logs locally. */
export function createLogger(config: Pick<AppConfig, "logFormat" | "env">): LoggerService {
  return new ConsoleLogger({
    json: config.logFormat === "json",
    colors: config.logFormat === "pretty",
    logLevels: config.env === "test" ? ["error"] : ["log", "warn", "error", "fatal"],
  });
}
