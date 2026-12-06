import 'dotenv/config';
import { defineConfig } from 'vitest/config';

if (!process.env.TEST_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL is not set in .env');
}

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    fileParallelism: false,                    
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL!,
      AUTH_RATE_LIMIT: '1000',
    },
    coverage: { provider: 'v8', reporter: ['text', 'html'], include: ['src/**'] },
  },
});