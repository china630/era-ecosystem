/**
 * Serialize audit hash-chain appends for one organization inside an open transaction.
 * Uses a transaction-scoped advisory lock so parallel writers cannot share the same prevHash.
 */
export async function lockOrgAuditChainForUpdate(
  tx: {
    $executeRaw: (
      query: TemplateStringsArray,
      ...values: unknown[]
    ) => Promise<unknown>;
  },
  organizationId: string,
): Promise<void> {
  // hashtext → int4; namespace prefix avoids colliding with other advisory lock users.
  await tx.$executeRaw`
    SELECT pg_advisory_xact_lock(hashtext(${`audit-chain:${organizationId}`}))
  `;
}
