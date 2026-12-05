import { Global, Module } from "@nestjs/common";
import { Database, poolProvider } from "./database.js";

/** Global: every module reaches PostgreSQL only through Database. */
@Global()
@Module({
  providers: [poolProvider, Database],
  exports: [Database],
})
export class DatabaseModule {}
