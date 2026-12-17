import { connectDB, disconnectDB } from '../config/db.js';
import { seedDatabase } from './seedData.js';

async function main() {
  const forceReset = process.argv.includes('--reset');
  await connectDB();
  const result = await seedDatabase({ forceReset });
  console.log('[Seed]', result);
  await disconnectDB();
}

main().catch((err) => {
  console.error('[Seed Error]', err);
  process.exit(1);
});
