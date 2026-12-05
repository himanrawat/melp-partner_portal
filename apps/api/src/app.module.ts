import { Module } from "@nestjs/common";
import { ConfigModule } from "./platform/config/config.module.js";
import { DatabaseModule } from "./platform/database/database.module.js";
import { HealthModule } from "./platform/health/health.module.js";
import { OutboxModule } from "./platform/outbox/outbox.module.js";

/**
 * Wires the API together. Business modules (modules/*) are added here as
 * they are built; see docs/CODE_STRUCTURE.md §3.
 */
@Module({
  imports: [ConfigModule, DatabaseModule, OutboxModule, HealthModule],
})
export class AppModule {}
