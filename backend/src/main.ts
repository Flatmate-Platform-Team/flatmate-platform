import { existsSync } from "node:fs";
import { resolve } from "node:path";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { loadEnvFile } from "node:process";
import { Operations } from "./operations";
import { AppModule } from "./app.module";

const backendEnvFile = resolve(process.cwd(), ".env");
if (existsSync(backendEnvFile)) {
  loadEnvFile(backendEnvFile);
}

async function bootstrap() {
  process.on("uncaughtExceptionMonitor", (_error, origin) =>
    console.error(JSON.stringify({ event: "api.fatal", origin })),
  );
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.use(app.get(Operations).middleware);
  const proxyHopsSetting = process.env.TRUST_PROXY_HOPS ?? "0";
  if (!/^[0-5]$/.test(proxyHopsSetting)) {
    throw new Error("TRUST_PROXY_HOPS must be an integer from 0 to 5.");
  }
  // Express ignores forwarded IP headers unless an explicitly configured proxy hop count is trusted.
  app.getHttpAdapter().getInstance().set("trust proxy", Number(proxyHopsSetting));
  const allowedOrigins = (
    process.env.CORS_ORIGIN ?? "http://localhost:3000,http://localhost:8081,http://localhost:19006"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  const isDevelopment = process.env.NODE_ENV !== "production";
  app.enableCors({
    origin: (origin, callback) => {
      const isLocalDevelopmentOrigin =
        isDevelopment &&
        /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})(:\d+)?$/.test(
          origin ?? "",
        );
      if (!origin || allowedOrigins.includes(origin) || isLocalDevelopmentOrigin) {
        callback(null, true);
        return;
      }
      callback(new Error("Origin is not allowed by CORS"), false);
    },
    credentials: true,
  });
  const port = Number(process.env.PORT ?? 4000);
  // Bind explicitly to IPv4 on every interface so physical devices on the
  // same LAN can reach the development API (localhost alone is device-local).
  await app.listen(port, "0.0.0.0");
  console.log(`API listening on 0.0.0.0:${port} (all IPv4 interfaces)`);
}

bootstrap();
