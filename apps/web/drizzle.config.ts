import { defineConfig } from 'drizzle-kit';
import { z } from 'zod';

const databaseUrl = z.url().safeParse(process.env.DATABASE_URL);
if (!databaseUrl.success) {
  throw new Error('DATABASE_URL must be a valid URL for database commands.');
}

export default defineConfig({
  out: './drizzle',
  schema: './src/db/schema.ts',
  dialect: 'postgresql',
  dbCredentials: {
    url: databaseUrl.data,
  },
});
