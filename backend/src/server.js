import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { createApp } from './app.js';
import { seedDatabase } from './seed/seedData.js';
import { OptimizationRun } from './models/OptimizationRun.js';
import { executeOptimization } from './services/scheduleService.js';

async function warmInitialOptimization() {
  const existingRuns = await OptimizationRun.countDocuments({ runType: 'Optimization' });
  if (existingRuns > 0) return;

  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      await executeOptimization({
        baselineStrategy: 'EDD',
        useMlPredictions: true,
        applyToDatabase: true,
      });
      console.log('[Warmup] Initial OR-Tools CP-SAT optimization schedule generated.');
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

async function startServer() {
  await connectDB();
  const seedResult = await seedDatabase({ forceReset: false });
  if (seedResult.seeded) {
    console.log('[Seed] Initialized factory demo data:', seedResult.counts);
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[OptiFactory Backend] Running on http://localhost:${env.port}`);
    warmInitialOptimization().catch(() => {});
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('[Fatal Startup Error]', err);
  process.exit(1);
});
