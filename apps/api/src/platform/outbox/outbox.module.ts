import { Global, Module } from "@nestjs/common";
import { OUTBOX_REGISTRY } from "@melp/contracts";
import { OUTBOX_REGISTRY_TOKEN, OutboxWriter } from "./outbox-writer.js";

/** Global: any module's use case can write events in its withTenant() transaction. */
@Global()
@Module({
  providers: [{ provide: OUTBOX_REGISTRY_TOKEN, useValue: OUTBOX_REGISTRY }, OutboxWriter],
  exports: [OutboxWriter],
})
export class OutboxModule {}
