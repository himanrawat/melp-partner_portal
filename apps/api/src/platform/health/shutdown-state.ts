import { type BeforeApplicationShutdown, Inject, Injectable, Logger } from "@nestjs/common";
import { setTimeout as sleep } from "node:timers/promises";
import { APP_CONFIG, type AppConfig } from "../config/config.js";

/**
 * Graceful shutdown, step one: on SIGTERM, report "not ready" and keep
 * serving for SHUTDOWN_DRAIN_MS so the load balancer drains this instance.
 * Nest then stops accepting connections and lets in-flight requests finish.
 */
@Injectable()
export class ShutdownState implements BeforeApplicationShutdown {
  private readonly logger = new Logger(ShutdownState.name);
  private draining = false;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  get isDraining(): boolean {
    return this.draining;
  }

  async beforeApplicationShutdown(signal?: string): Promise<void> {
    this.draining = true;
    this.logger.log({ msg: "draining before shutdown", signal, drainMs: this.config.shutdownDrainMs });
    if (this.config.shutdownDrainMs > 0) await sleep(this.config.shutdownDrainMs);
  }
}
