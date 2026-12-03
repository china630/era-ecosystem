/** Stage1 F10 — outlet SSE heartbeat + stub push events. */
import { Controller, Get, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { prisma } from "@/lib/prisma";
import {
  enterFnbStaff,
  fnbNestSession,
  runWithFnbTenant,
  sendRouteError,
} from "../../bridge";

const HEARTBEAT_MS = 15_000;
const STUB_PUSH_MS = 30_000;

@Controller()
export class StreamOutletIdController {
  @Get("api/stream/outlet/:id")
  async streamOutlet(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const outletId = httpReq.params.id;
        const outlet = await prisma.outlet.findFirst({
          where: { id: outletId },
          select: { id: true, name: true },
        });
        if (!outlet) {
          httpRes.status(404).json({ error: "Outlet not found" });
          return;
        }

        httpRes.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        });
        httpRes.write(`event: ready\ndata: ${JSON.stringify({ outletId: outlet.id })}\n\n`);

        const pushStub = async () => {
          const [tableCount, pendingFiscal] = await Promise.all([
            prisma.posTable.count({
              where: { outletId, status: "OCCUPIED" },
            }),
            prisma.ticket.count({
              where: {
                outletId,
                status: { in: ["OPEN", "HELD", "CLOSED"] },
                fiscalStatus: { in: ["PENDING", "FAILED"] },
              },
            }),
          ]);
          const payload = {
            type: "stub",
            outletId: outlet.id,
            tables: { occupied: tableCount },
            kds: { bumpVersion: Date.now() },
            fiscal: { pending: pendingFiscal },
          };
          httpRes.write(`event: outlet\ndata: ${JSON.stringify(payload)}\n\n`);
        };

        const heartbeat = () => {
          httpRes.write(`event: ping\ndata: ${JSON.stringify({ t: Date.now() })}\n\n`);
        };

        await pushStub();
        heartbeat();
        const hbTimer = setInterval(heartbeat, HEARTBEAT_MS);
        const stubTimer = setInterval(() => void pushStub(), STUB_PUSH_MS);
        httpReq.on("close", () => {
          clearInterval(hbTimer);
          clearInterval(stubTimer);
        });
      });
    } catch (err) {
      if (!httpRes.headersSent) {
        await sendRouteError(httpRes, err);
      } else {
        httpRes.end();
      }
    }
  }
}