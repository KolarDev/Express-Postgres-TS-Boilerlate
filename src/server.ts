import app from './app';
import dotenv from 'dotenv'; 

dotenv.config();

// Import Prisma and config validation
import{ prisma } from "./lib/prisma";
import { redis } from "./lib/redis";
import { config } from "./config/envSchema";

// 🔥 SCALABLE WORKER INITIALIZATION
import { allWorkers, initWorkers } from "./workers";
initWorkers();

const port = config.PORT || 5052;
const server = app.listen(port, () => {
  console.log(`🚀 App running on port ${port}`);
});

// Graceful shutdown for unhandled promise rejections
process.on("unhandledRejection", (err: unknown) => {
  if (err instanceof Error) {
    console.error("UNHANDLED REJECTION 🔥:", err.name, err.message);
  } else {
    console.error("UNHANDLED REJECTION 🔥:", err);
  }

  server.close(() => {
    process.exit(1);
  });
});

// Handle uncaught exceptions (synchronous code errors)
process.on("uncaughtException", (err: Error) => {
  console.error("UNCAUGHT EXCEPTION 🔥:", err.name, err.message);
  process.exit(1);
});

// Graceful shutdown logic
const gracefulShutdown = async (signal: string) => {
  console.log(`👋 ${signal} received. Closing server gracefully...`);

  // 🔥 SCALABLE SHUTDOWN
  // This closes every worker in the allWorkers array at once
  console.log("⏳ Closing background workers...");
  await Promise.all(allWorkers.map(worker => worker.close()));

  // 🔥 Close Redis and Prisma
  await redis.quit();
  await prisma.$disconnect();
  
  server.close(() => {
    console.log("💥 Server closed.");
    process.exit(0);
  });
};

process.on("SIGINT", () => gracefulShutdown("SIGINT")); // Ctrl+C
process.on("SIGTERM", () => gracefulShutdown("SIGTERM")); // System termination
