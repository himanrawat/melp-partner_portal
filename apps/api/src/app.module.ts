import { Module } from "@nestjs/common";
import { AccessModule } from "./modules/access/access.module.js";
import { IdentityModule } from "./modules/identity/identity.module.js";
import { OnboardingModule } from "./modules/onboarding/onboarding.module.js";
import { OrganizationsModule } from "./modules/organizations/organizations.module.js";
import { AuditModule } from "./modules/audit/audit.module.js";
import { CommercialRulesModule } from "./modules/commercial-rules/commercial-rules.module.js";
import { DealsModule } from "./modules/deals/deals.module.js";
import { NotificationsModule } from "./modules/notifications/notifications.module.js";
import { AuthModule } from "./platform/auth/auth.module.js";
import { ConfigModule } from "./platform/config/config.module.js";
import { DatabaseModule } from "./platform/database/database.module.js";
import { HealthModule } from "./platform/health/health.module.js";
import { OutboxModule } from "./platform/outbox/outbox.module.js";
import { OpenApiModule } from "./platform/openapi/openapi.module.js";

/**
 * Wires the API together. Business modules (modules/*) are added here as
 * they are built; see docs/CODE_STRUCTURE.md §3.
 */
@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    AuthModule,
    OutboxModule,
    HealthModule,
    OpenApiModule,
    IdentityModule,
    AccessModule,
    OnboardingModule,
    OrganizationsModule,
    AuditModule,
    NotificationsModule,
    CommercialRulesModule,
    DealsModule,
  ],
})
export class AppModule {}
