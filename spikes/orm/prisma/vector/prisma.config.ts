// Separate contract for spike criterion 3 (filtered vector query): the main
// schema does not use pgvector until the AI phase (Phase 3).
import 'dotenv/config';
import pgvector from '@prisma/orm-extension-pgvector/control';
import { defineConfig as ormConfig, postgres17, postgresDriver } from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

export default definePrismaConfig({
  orm: ormConfig({
    contract: {
      path: './contract.prisma',
      requiredCapabilities: [...postgres17, ...postgresDriver],
    },
    extensions: [pgvector],
    db: { connection: process.env['DATABASE_URL']! },
  }),
});
