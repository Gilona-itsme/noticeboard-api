import 'dotenv/config';
import { execSync } from 'node:child_process';

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  console.error('❌ TEST_DATABASE_URL не задано в .env');
  process.exit(1);
}

if (!url.includes('_test')) {
  console.error(`❌ TEST_DATABASE_URL не схожий на тестову базу: ${url}`);
  process.exit(1);
}

try {
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit',
  });
  console.log(`✅ Міграції застосовано до ${new URL(url).pathname.slice(1)}`);
} catch {
  console.error('❌ Не вдалося застосувати міграції до тестової бази');
  process.exit(1);
}