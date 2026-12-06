import { Logger } from "@nestjs/common";
import { assertOtpCanIssue, OtpDeliveryError } from "./dbo-otp-policy";

export type OtpDeliveryMessage = {
  challengeId: string;
  code: string;
  identifier: string;
  channel: "RETAIL" | "CORPORATE";
};

export interface OtpDeliveryPort {
  deliver(message: OtpDeliveryMessage): Promise<void>;
}

const stubByChallenge = new Map<string, string>();
const stubLatestByIdentifier = new Map<string, string>();

function productionNode(env: NodeJS.ProcessEnv): boolean {
  return (env.NODE_ENV ?? "").trim().toLowerCase() === "production";
}

/** Test-only read. Returns nothing when NODE_ENV=production. */
export function readLatestStubOtpForTests(identifier: string): string | undefined {
  if (productionNode(process.env)) return undefined;
  return stubLatestByIdentifier.get(identifier.trim().toUpperCase());
}

export function resetStubOtpForTests(): void {
  stubByChallenge.clear();
  stubLatestByIdentifier.clear();
}

/**
 * In-memory delivery for lab/tests. Records the code and logs nothing.
 * Refuses to record when NODE_ENV=production.
 */
export class StubOtpDelivery implements OtpDeliveryPort {
  async deliver(message: OtpDeliveryMessage): Promise<void> {
    if (productionNode(process.env)) {
      throw new OtpDeliveryError("stub OTP delivery is disabled");
    }
    stubByChallenge.set(message.challengeId, message.code);
    stubLatestByIdentifier.set(message.identifier.trim().toUpperCase(), message.code);
  }
}

/**
 * Live sender. Wire body matches `@era/integrations-kit` sms_generic
 * (`to` / `text` / `msisdn` / `message`, Bearer + X-Api-Key) so a bank SMS
 * gateway can sit behind BANK_OTP_API_URL without importing the CRM kit.
 * The provider response body is never logged (it may echo the code).
 */
export class LiveOtpDelivery implements OtpDeliveryPort {
  private readonly log = new Logger(LiveOtpDelivery.name);

  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  async deliver(message: OtpDeliveryMessage): Promise<void> {
    const url = this.env.BANK_OTP_API_URL?.trim() ?? "";
    const apiKey = this.env.BANK_OTP_API_KEY?.trim() ?? "";
    const provider = this.env.BANK_OTP_PROVIDER?.trim() ?? "";
    if (!url || !apiKey || !provider) {
      throw new OtpDeliveryError("OTP provider is not configured");
    }
    const text = `Verification code: ${message.code}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "X-Api-Key": apiKey,
        },
        body: JSON.stringify({
          provider,
          to: message.identifier,
          text,
          msisdn: message.identifier,
          message: text,
          channel: message.channel,
        }),
      });
    } catch (err) {
      this.log.warn(`OTP provider request failed: ${err instanceof Error ? err.name : "error"}`);
      throw new OtpDeliveryError("OTP provider request failed");
    }
    if (!res.ok) {
      this.log.warn(`OTP provider rejected delivery (HTTP ${res.status})`);
      throw new OtpDeliveryError("OTP provider rejected the message");
    }
  }
}

export function createOtpDelivery(env: NodeJS.ProcessEnv = process.env): OtpDeliveryPort {
  const kind = assertOtpCanIssue(env);
  return kind === "live" ? new LiveOtpDelivery(env) : new StubOtpDelivery();
}
