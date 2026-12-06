import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { HotelNativeModule } from "../../nest/native/hotel-native.module";

export type HttpRoute = { method: string; path: string };

export function normalizeRoutePath(raw: string): string {
  const withSlash = raw.startsWith("/") ? raw : `/${raw}`;
  return withSlash.length > 1 && withSlash.endsWith("/") ? withSlash.slice(0, -1) : withSlash;
}

export function routeKey(route: HttpRoute): string {
  return `${route.method} ${normalizeRoutePath(route.path)}`;
}

type Layer = {
  route?: { path: string; methods: Record<string, boolean> };
  name?: string;
  handle?: { stack?: Layer[] };
  path?: string;
};

/** Express 4/5 router stack, including Nest's mounted router. */
export function collectExpressRoutes(http: { router?: { stack?: Layer[] }; _router?: { stack?: Layer[] } }): HttpRoute[] {
  const routes: HttpRoute[] = [];
  const walk = (layers: Layer[] | undefined) => {
    if (!layers) return;
    for (const layer of layers) {
      if (layer.route) {
        for (const [method, enabled] of Object.entries(layer.route.methods)) {
          if (!enabled) continue;
          routes.push({ method: method.toUpperCase(), path: normalizeRoutePath(layer.route.path) });
        }
      }
      if (layer.handle?.stack) walk(layer.handle.stack);
    }
  };
  walk(http.router?.stack ?? http._router?.stack);
  routes.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
  return routes;
}

export async function bootHotelHttp(): Promise<{ app: INestApplication; baseUrl: string; routes: HttpRoute[] }> {
  const moduleRef = await Test.createTestingModule({ imports: [HotelNativeModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  await app.init();
  await app.listen(0, "127.0.0.1");
  const address = app.getHttpServer().address();
  const port = typeof address === "object" && address ? address.port : 0;
  const routes = collectExpressRoutes(app.getHttpAdapter().getInstance());
  return { app, baseUrl: `http://127.0.0.1:${port}`, routes };
}
