import "./instrument";
import "reflect-metadata";
/**
 * Express `res.json()` uses `JSON.stringify`, which throws on `BigInt`.
 * Prisma exposes BigInt columns (e.g. `Organization.storageUsedBytes`, `OrganizationDataSnapshot.sizeBytes`)
 * and any controller returning such a row would 500 with `TypeError: Do not know how to serialize a BigInt`.
 * Serializing BigInt as a decimal string is the conventional Node + Express fix.
 */
if (typeof (BigInt.prototype as { toJSON?: () => string }).toJSON !== "function") {
  Object.defineProperty(BigInt.prototype, "toJSON", {
    value: function toJSON(this: bigint): string {
      return this.toString();
    },
    writable: true,
    configurable: true,
  });
}
import { Logger, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { NextFunction, Request, Response } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { HEALTH_CHECK_PAYLOAD, healthCheckWithDiagnostics } from "./common/health-payload";
import { HttpApiExceptionFilter } from "./common/http-api-exception.filter";
import { AppModule } from "./app.module";

async function bootstrap() {
  const logger = new Logger("Bootstrap");
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableShutdownHooks();
  app.use(cookieParser());
  if (process.env.NODE_ENV === "production") {
    const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 1);
    app.set(
      "trust proxy",
      Number.isFinite(trustProxyHops) && trustProxyHops >= 0 ? trustProxyHops : 1,
    );
    app.use(
      helmet({
        contentSecurityPolicy: false,
        crossOriginResourcePolicy: { policy: "cross-origin" },
      }),
    );
  }
  const devOriginOk = (origin: string | undefined): boolean => {
    if (!origin) return true;
    try {
      const u = new URL(origin);
      if (u.protocol !== "http:") return false;
      if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]")
        return true;
      if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(u.hostname)) return true;
      if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(u.hostname)) return true;
      return false;
    } catch {
      return false;
    }
  };

  const extensionOriginAllowed = (origin: string | undefined): boolean => {
    if (!origin?.length) return false;
    if (
      /^chrome-extension:\/\/.+/i.test(origin) ||
      /^moz-extension:\/\/.+/i.test(origin)
    ) {
      if (process.env.NODE_ENV !== "production") return true;
      const allow = (process.env.CORS_EXTENSION_ORIGINS ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      return allow.includes(origin);
    }
    return false;
  };

  app.enableCors({
    origin: (
      origin: string | undefined,
      cb: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (extensionOriginAllowed(origin)) {
        cb(null, true);
        return;
      }
      if (process.env.NODE_ENV === "production") {
        const fromEnv = (process.env.CORS_ORIGINS ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const allow = [
          ...new Set([
            ...fromEnv,
            "http://localhost:3000",
            "http://127.0.0.1:3000",
          ]),
        ];
        if (!origin || allow.includes(origin)) cb(null, true);
        else cb(null, false);
        return;
      }
      cb(null, devOriginOk(origin));
    },
    credentials: true,
  });

  /** Legacy GET /health (без префикса /api): тот же JSON, что и GET /api/health — для старых балансировщиков и мониторингов. */
  app.use((req: Request, res: Response, next: NextFunction) => {
    const path = (req.url ?? "").split("?")[0];
    if (path === "/health" && req.method === "GET") {
      res.status(200).json(healthCheckWithDiagnostics());
      return;
    }
    next();
  });

  /** v5.7–v5.8: whitelist + forbidNonWhitelisted (строгий режим TZ.md). */
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new HttpApiExceptionFilter());
  app.setGlobalPrefix("api");

  const swaggerConfig = new DocumentBuilder()
    .setTitle("ERA Finance API")
    .setDescription(
      "Core MVP: JWT Bearer (access). Refresh token — HttpOnly cookie для POST /api/auth/refresh. Extension: POST /api/auth/extension/refresh (cookie refresh_token_ext, см. TZ §13.6).",
    )
    .setVersion("0.1.0")
    .addBearerAuth(
      {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Access token из POST /api/auth/login или /api/auth/register",
      },
      "bearer",
    )
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("docs", app, document);

  const { PrismaService } = await import("./prisma/prisma.service");
  const { bootFinanceRuntimeConfig } = await import("./control-plane/runtime-config.controller");
  try {
    const prisma = app.get(PrismaService);
    await bootFinanceRuntimeConfig(prisma);
  } catch (err) {
    logger.warn(
      `Finance runtime-config boot skipped: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const port = process.env.API_PORT ?? "4100";
  await app.listen(Number(port), "0.0.0.0");
  logger.log(
    `API http://0.0.0.0:${port}  health GET /api/health (legacy GET /health)  Swagger http://0.0.0.0:${port}/api/docs`,
  );
}

bootstrap();
