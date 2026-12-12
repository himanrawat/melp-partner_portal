import { Module } from "@nestjs/common";
import { Applications } from "./applications.js";

/**
 * The partner application table (ADR 0011), with no dependencies of its own,
 * so identity (the access check), access (sign-up and Melp's decisions) and
 * onboarding (the partner's answers) can all use it without a cycle.
 */
@Module({ providers: [Applications], exports: [Applications] })
export class ApplicationsModule {}
