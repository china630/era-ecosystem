"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";

function BuyerSsoCallbackInner() {
  const { t } = useTranslation();
  const params = useSearchParams();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const email = params.get("email");
    const organizationId = params.get("organizationId");
    const counterpartyId = params.get("counterpartyId");
    const expiresAt = params.get("expiresAt");
    const signature = params.get("signature");
    const jti = params.get("jti");
    const fullName = params.get("fullName") ?? undefined;
    if (
      !email ||
      !organizationId ||
      !counterpartyId ||
      !expiresAt ||
      !signature
    ) {
      setError(t("buyerSso.missingParams"));
      return;
    }
    void (async () => {
      const res = await fetch("/api/auth/buyer-sso/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          fullName,
          organizationId,
          counterpartyId,
          expiresAt: Number(expiresAt),
          signature,
          jti: jti ?? undefined,
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        setError(text || t("buyerSso.failed"));
        return;
      }
      router.replace("/buyer");
    })();
  }, [params, router, t]);

  if (error) {
    return (
      <main className="p-8">
        <h1 className="text-lg font-semibold">{t("buyerSso.title")}</h1>
        <p className="text-red-600">{error}</p>
      </main>
    );
  }
  return (
    <main className="p-8">
      <p>{t("buyerSso.signingIn")}</p>
    </main>
  );
}

export default function BuyerSsoCallbackPage() {
  const { t } = useTranslation();
  return (
    <Suspense
      fallback={
        <main className="p-8">
          <p>{t("buyerSso.signingIn")}</p>
        </main>
      }
    >
      <BuyerSsoCallbackInner />
    </Suspense>
  );
}
