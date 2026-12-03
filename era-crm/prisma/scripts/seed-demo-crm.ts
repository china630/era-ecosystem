/**
 * Org-scoped CRM demo seed for SHOW/Demo lab.
 * Usage (from era-crm): npx tsx prisma/scripts/seed-demo-crm.ts
 * Requires DATABASE_URL + bound organization (ERA_SATELLITE_ORGANIZATION_ID or Tenant row).
 */
import { PrismaClient, LeadStage } from "@prisma/client";
import { hashPassword } from "@era/satellite-kit";

const prisma = new PrismaClient();

async function resolveOrgId(): Promise<string> {
  const fromEnv = process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim();
  if (fromEnv) return fromEnv;
  const tenant = await prisma.tenant.findFirst({ orderBy: { createdAt: "asc" } });
  if (!tenant) throw new Error("No Tenant row and no ERA_SATELLITE_ORGANIZATION_ID");
  return tenant.organizationId;
}

async function main() {
  const organizationId = await resolveOrgId();
  console.info(`[seed-demo-crm] org=${organizationId}`);

  let role = await prisma.role.findFirst({
    where: { organizationId, code: "SALES_AGENT" },
  });
  if (!role) {
    role = await prisma.role.create({
      data: {
        organizationId,
        code: "SALES_AGENT",
        name: "Sales agent",
        permissionsJson: "[]",
        isSystem: true,
        permissionCatalogVersion: 4,
      },
    });
  }

  const botLogin = "bot-demo";
  const passwordHash = await hashPassword("demo-bot-12");
  const bot = await prisma.user.upsert({
    where: {
      organizationId_login: { organizationId, login: botLogin },
    },
    create: {
      organizationId,
      login: botLogin,
      fullName: "Demo Bot",
      passwordHash,
      roleId: role.id,
      status: "ACTIVE",
    },
    update: { status: "ACTIVE", roleId: role.id },
  });

  let pipeline = await prisma.pipeline.findFirst({
    where: { organizationId, isDefault: true },
    include: { stages: { orderBy: { sortOrder: "asc" } } },
  });
  if (!pipeline) {
    pipeline = await prisma.pipeline.create({
      data: {
        organizationId,
        name: "Default",
        isDefault: true,
        stages: {
          create: [
            { organizationId, name: "NEW", sortOrder: 0, kind: "OPEN", legacyStage: "NEW" },
            {
              organizationId,
              name: "CONTACTED",
              sortOrder: 1,
              kind: "OPEN",
              legacyStage: "CONTACTED",
            },
            {
              organizationId,
              name: "QUALIFIED",
              sortOrder: 2,
              kind: "OPEN",
              legacyStage: "QUALIFIED",
            },
            {
              organizationId,
              name: "PROPOSAL",
              sortOrder: 3,
              kind: "OPEN",
              legacyStage: "PROPOSAL",
            },
            { organizationId, name: "WON", sortOrder: 4, kind: "WON", legacyStage: "WON" },
            { organizationId, name: "LOST", sortOrder: 5, kind: "LOST", legacyStage: "LOST" },
          ],
        },
      },
      include: { stages: { orderBy: { sortOrder: "asc" } } },
    });
  }

  const stages = pipeline.stages;
  const stageByLegacy = (legacy: LeadStage) =>
    stages.find((s) => s.legacyStage === legacy) ?? stages[0]!;

  const titles = [
    "Nafta Hotel upsell",
    "Clinic demo request",
    "Retail partner MMC",
    "F&B outlet lead",
    "Wholesale VOEN import",
    "Construction bid",
    "Logistics fleet",
    "Bank DBO interest",
    "Auto service lead",
    "Finance CP follow-up",
    "WhatsApp inbound",
    "Site form demo",
  ];
  const stageCycle: LeadStage[] = [
    "NEW",
    "CONTACTED",
    "QUALIFIED",
    "PROPOSAL",
    "WON",
    "LOST",
    "NEW",
    "CONTACTED",
    "QUALIFIED",
    "PROPOSAL",
    "NEW",
    "CONTACTED",
  ];

  const leadIds: string[] = [];
  for (let i = 0; i < titles.length; i++) {
    const stage = stageCycle[i]!;
    const pipeStage = stageByLegacy(stage);
    const existing = await prisma.lead.findFirst({
      where: { organizationId, title: titles[i] },
    });
    if (existing) {
      leadIds.push(existing.id);
      continue;
    }
    const lead = await prisma.lead.create({
      data: {
        organizationId,
        title: titles[i]!,
        contactRef: `+99450${String(1000000 + i).slice(0, 7)}`,
        contactPhone: `+99450${String(1000000 + i).slice(0, 7)}`,
        stage,
        channel: i % 2 === 0 ? "whatsapp" : "phone",
        partyKind: i % 3 === 0 ? "LEGAL_ENTITY" : "INDIVIDUAL",
        companyName: i % 3 === 0 ? `Demo Co ${i}` : null,
        prospectType: i % 4 === 0 ? "PARTNER" : "CUSTOMER",
        ownerId: bot.id,
        estimatedAmount: 1000 + i * 250,
        pipelineId: pipeline.id,
        stageId: pipeStage.id,
        nextContactAt: new Date(Date.now() + (i - 2) * 86400000),
      },
    });
    leadIds.push(lead.id);
    await prisma.leadStageHistory.create({
      data: {
        organizationId,
        leadId: lead.id,
        fromStage: null,
        toStage: stage,
      },
    });
  }

  for (let i = 0; i < 4; i++) {
    const leadId = leadIds[i]!;
    const exists = await prisma.visit.findFirst({
      where: { organizationId, leadId, notes: `Demo visit ${i + 1}` },
    });
    if (exists) continue;
    await prisma.visit.create({
      data: {
        organizationId,
        leadId,
        notes: `Demo visit ${i + 1}`,
        addressLabel: `Baku demo site ${i + 1}`,
        latitude: 40.4 + i * 0.01,
        longitude: 49.8 + i * 0.01,
      },
    });
  }

  let connection = await prisma.integrationConnection.findFirst({
    where: { organizationId, providerKey: "mock_telegram" },
  });
  if (!connection) {
    connection = await prisma.integrationConnection.create({
      data: {
        organizationId,
        providerKey: "mock_telegram",
        category: "MESSENGER",
        displayName: "Demo Telegram",
        status: "ACTIVE",
        enabled: true,
        secretsEnc: "{}",
        configJson: "{}",
      },
    });
  }

  for (let i = 0; i < 2; i++) {
    const leadId = leadIds[i]!;
    const externalChatId = `demo-chat-${i + 1}`;
    let conv = await prisma.conversation.findFirst({
      where: { connectionId: connection.id, externalChatId },
    });
    if (!conv) {
      conv = await prisma.conversation.create({
        data: {
          organizationId,
          connectionId: connection.id,
          channel: "mock_telegram",
          externalChatId,
          contactName: `Demo contact ${i + 1}`,
          contactPhone: `+99455${1000000 + i}`,
          leadId,
          status: "OPEN",
          unreadCount: 1,
          lastMessageAt: new Date(),
          lastInboundAt: new Date(),
        },
      });
      await prisma.message.create({
        data: {
          organizationId,
          conversationId: conv.id,
          direction: "IN",
          type: "text",
          text: `Hello from demo conversation ${i + 1}`,
          status: "DELIVERED",
          sentAt: new Date(),
        },
      });
      await prisma.message.create({
        data: {
          organizationId,
          conversationId: conv.id,
          direction: "OUT",
          type: "text",
          text: "Thanks — demo reply",
          status: "SENT",
          sentAt: new Date(),
        },
      });
    }
  }

  const due = new Date();
  due.setHours(18, 0, 0, 0);
  const overdue = new Date(Date.now() - 86400000);
  for (const [idx, when] of [
    [0, overdue],
    [1, due],
    [2, due],
  ] as const) {
    const leadId = leadIds[idx]!;
    const title = idx === 0 ? "Demo overdue call" : `Demo task today ${idx}`;
    const exists = await prisma.task.findFirst({
      where: { organizationId, title },
    });
    if (exists) continue;
    await prisma.task.create({
      data: {
        organizationId,
        leadId,
        title,
        dueAt: when,
        assigneeId: bot.id,
      },
    });
  }

  const unsortedTitle = "Demo unsorted inbound";
  const unsorted = await prisma.lead.findFirst({
    where: { organizationId, title: unsortedTitle },
  });
  if (!unsorted) {
    await prisma.lead.create({
      data: {
        organizationId,
        title: unsortedTitle,
        contactRef: "+994709999999",
        stage: "NEW",
        channel: "whatsapp",
        partyKind: "INDIVIDUAL",
        isUnsorted: true,
        pipelineId: pipeline.id,
        stageId: stageByLegacy("NEW").id,
      },
    });
  }

  const company = await prisma.company.findFirst({
    where: { organizationId, name: "Demo Partner MMC" },
  });
  const companyRow =
    company ??
    (await prisma.company.create({
      data: {
        organizationId,
        name: "Demo Partner MMC",
        taxId: "1234567890",
      },
    }));
  const contactExists = await prisma.contact.findFirst({
    where: { organizationId, fullName: "Demo Contact" },
  });
  if (!contactExists) {
    await prisma.contact.create({
      data: {
        organizationId,
        fullName: "Demo Contact",
        phone: "+994501112233",
        companyId: companyRow.id,
      },
    });
  }

  console.info(
    `[seed-demo-crm] done — bot login=${botLogin} password=demo-bot-12 leads=${leadIds.length}`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
