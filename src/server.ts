import { Server } from "http";
import app from "./app";
import { closeDB, connectDB, env } from "./config";

let server: Server | undefined;

const startServer = async (): Promise<void> => {
  try {
    await connectDB();

    server = app.listen(env.PORT, () => {
      console.log(
        `[server] Bechedaw.com server listening on http://localhost:${env.PORT} (${env.NODE_ENV})`
      );
    });
  } catch (error) {
    console.error("[server] Failed to start server:", error);
    process.exit(1);
  }
};

const shutdown = async (signal: string): Promise<void> => {
  console.log(`[server] Received ${signal}. Shutting down gracefully...`);
  if (server) {
    server.close(async () => {
      await closeDB();
      process.exit(0);
    });
  } else {
    await closeDB();
    process.exit(0);
  }
};

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
  console.error("[server] Unhandled Rejection:", reason);
  if (server) {
    server.close(() => process.exit(1));
  } else {
    process.exit(1);
  }
});

process.on("uncaughtException", (error) => {
  console.error("[server] Uncaught Exception:", error);
  process.exit(1);
});

void startServer();
