import { z } from "zod";

/** Device token prefix for ERA Lab Connector (mirrors attendance `att_`). */
export const LIS_CONNECTOR_TOKEN_PREFIX = "lisc_";

export const lisConnectorStatusSchema = z.enum(["PENDING", "ACTIVE", "REVOKED", "REJECTED"]);
export type LisConnectorStatus = z.infer<typeof lisConnectorStatusSchema>;

export const lisSendModeSchema = z.enum([
  "AUTO_SEND",
  "TECH_REVIEW",
  "CAPTURE_ONLY",
  "AUTO_PUBLISH",
]);
export type LisSendMode = z.infer<typeof lisSendModeSchema>;

/** Desktop self-registration (session auth, not machine token). Idempotent per (org, installId). */
export const lisConnectorRegisterRequestSchema = z.object({
  installId: z.string().trim().min(8).max(128),
  machineFingerprint: z.string().trim().min(16).max(128),
  hostname: z.string().trim().min(1).max(128),
  appVersion: z.string().trim().min(1).max(64),
});
export type LisConnectorRegisterRequest = z.infer<typeof lisConnectorRegisterRequestSchema>;

export const lisConnectorRegisterResponseSchema = z.object({
  connectorId: z.string().min(1),
  status: lisConnectorStatusSchema,
  statusReason: z.string().nullish(),
});
export type LisConnectorRegisterResponse = z.infer<typeof lisConnectorRegisterResponseSchema>;

/** `GET /api/lis/connectors/me?installId=` — `token` is present exactly once (first read after approval). */
export const lisConnectorMeResponseSchema = z.object({
  connectorId: z.string().min(1),
  status: lisConnectorStatusSchema,
  statusReason: z.string().nullish(),
  hostname: z.string().nullish(),
  approvedAt: z.string().nullish(),
  token: z.string().startsWith(LIS_CONNECTOR_TOKEN_PREFIX).optional(),
});
export type LisConnectorMeResponse = z.infer<typeof lisConnectorMeResponseSchema>;

/** Admin approve body. Never returns a token; the agent claims it through `/me`. */
export const lisConnectorApproveBodySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  sendMode: lisSendModeSchema.optional(),
  listeners: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        device: z.string().optional(),
        transport: z.string().optional(),
        addr: z.string().optional(),
        allow: z.array(z.string()).optional(),
        ack: z.string().optional(),
        encoding: z.string().optional(),
        framer: z.string().optional(),
        sendMode: lisSendModeSchema.optional(),
      }),
    )
    .max(40)
    .optional(),
});
export type LisConnectorApproveBody = z.infer<typeof lisConnectorApproveBodySchema>;

export const lisConnectorRejectBodySchema = z.object({
  reason: z.string().trim().min(1).max(500),
});
export type LisConnectorRejectBody = z.infer<typeof lisConnectorRejectBodySchema>;

export const lisConnectorRevokeBodySchema = z.object({
  reason: z.string().trim().max(500).optional(),
});
export type LisConnectorRevokeBody = z.infer<typeof lisConnectorRevokeBodySchema>;

/** `POST /api/lis/code-maps` — upsert one map row from the desktop app (session auth). */
export const lisCodeMapUpsertBodySchema = z
  .object({
    deviceId: z.string().min(1).optional(),
    listenerName: z.string().min(1).max(80).optional(),
    /** Optional: disambiguates `listenerName` across connectors of the same org. */
    installId: z.string().trim().min(8).max(128).optional(),
    deviceCode: z.string().trim().min(1).max(64),
    analyteCode: z.string().trim().min(1).max(64),
    serviceCode: z.string().trim().max(64).nullable().optional(),
    unitFactor: z.number().finite().nullable().optional(),
    unitOffset: z.number().finite().nullable().optional(),
    orderable: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.deviceId || v.listenerName), {
    message: "deviceId or listenerName required",
    path: ["deviceId"],
  });
export type LisCodeMapUpsertBody = z.infer<typeof lisCodeMapUpsertBodySchema>;

/** `GET /api/lis/labs` — read-only list of the org's connectors; no secrets. */
export const lisLabsResponseSchema = z.object({
  labs: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      status: lisConnectorStatusSchema,
      hostname: z.string().nullish(),
      lastSeenAt: z.string().nullish(),
      deviceCount: z.number().int().nonnegative(),
    }),
  ),
});
export type LisLabsResponse = z.infer<typeof lisLabsResponseSchema>;

/** Optional provenance on `POST /api/lab-orders/:id/results` for the connector staff channel. */
export const lisStaffResultSourceSchema = z.object({
  kind: z.literal("LIS"),
  deviceName: z.string().max(120).optional(),
  packetSha256: z.string().max(128).optional(),
});
export type LisStaffResultSource = z.infer<typeof lisStaffResultSourceSchema>;

export const lisPrintJobStatusSchema = z.enum([
  "QUEUED",
  "SENT",
  "PRINTED",
  "FAILED",
  "EXPIRED",
]);
export type LisPrintJobStatus = z.infer<typeof lisPrintJobStatusSchema>;

export const lisResultSetStateSchema = z.enum([
  "APPLIED",
  "HELD",
  "UNMATCHED",
  "DUPLICATE",
  "REJECTED",
]);
export type LisResultSetState = z.infer<typeof lisResultSetStateSchema>;

export const lisPairRequestSchema = z.object({
  orgCode: z.string().regex(/^\d{6}$/),
  pairingCode: z.string().regex(/^\d{8}$/),
  machineFingerprint: z.string().trim().min(16).max(128),
  appVersion: z.string().trim().min(1).max(64),
});
export type LisPairRequest = z.infer<typeof lisPairRequestSchema>;

export const lisPairResponseSchema = z.object({
  connectorId: z.string().min(1),
  token: z.string().startsWith(LIS_CONNECTOR_TOKEN_PREFIX),
  organization: z.object({
    id: z.string().min(1),
    code: z.string().regex(/^\d{6}$/),
    name: z.string().optional(),
  }),
  apiBase: z.string().url(),
});
export type LisPairResponse = z.infer<typeof lisPairResponseSchema>;

export const lisProfileStatusSchema = z.enum(["DRAFT", "UNVERIFIED", "VERIFIED"]);
export type LisProfileStatus = z.infer<typeof lisProfileStatusSchema>;

/** Connector runtime listener settings stored on LisDevice.config JSON. */
export const lisDeviceRuntimeConfigSchema = z.object({
  transport: z.string().optional(),
  addr: z.string().optional(),
  allow: z.array(z.string()).optional(),
  ack: z.string().optional(),
  encoding: z.string().optional(),
  framer: z.string().optional(),
  sendMode: lisSendModeSchema.optional(),
});
export type LisDeviceRuntimeConfig = z.infer<typeof lisDeviceRuntimeConfigSchema>;

export const lisResultReleaseModeSchema = z.enum(["confirm", "auto"]);
export type LisResultReleaseMode = z.infer<typeof lisResultReleaseModeSchema>;

export const lisDeviceConfigSchema = z.object({
  id: z.string(),
  name: z.string(),
  profileVersion: z.number().int().positive(),
  profileJson: z.unknown(),
  sendMode: lisSendModeSchema,
  /** v0.4.1: hold for tech confirm vs strict auto-send to buffer. */
  resultReleaseMode: lisResultReleaseModeSchema.default("confirm"),
  hostQueryEnabled: z.boolean().default(false),
  templateKey: z.string().optional(),
  templateVersion: z.string().optional(),
  profileStatus: lisProfileStatusSchema.optional(),
  /** Runtime transport/port/allow/ack from §11.2 SoR. */
  config: lisDeviceRuntimeConfigSchema.optional(),
  codeMap: z
    .array(
      z.object({
        deviceCode: z.string(),
        analyteCode: z.string(),
        serviceCode: z.string().optional(),
        unitFactor: z.number().optional(),
        unitOffset: z.number().optional(),
        orderable: z.boolean().default(true),
      }),
    )
    .default([]),
});
export type LisDeviceConfig = z.infer<typeof lisDeviceConfigSchema>;

export const lisSendPolicyModeSchema = z.enum(["MANUAL", "AUTO"]);
export const lisSendPolicySourceSchema = z.enum(["global", "device", "panel"]);

export const lisSendPolicySnapshotSchema = z.object({
  mode: lisSendPolicyModeSchema,
  source: lisSendPolicySourceSchema,
  autoSendEnabled: z.boolean(),
  devices: z
    .array(
      z.object({
        lisDeviceId: z.string(),
        name: z.string(),
        mode: lisSendPolicyModeSchema,
        source: lisSendPolicySourceSchema,
      }),
    )
    .default([]),
});
export type LisSendPolicySnapshot = z.infer<typeof lisSendPolicySnapshotSchema>;

export const lisConfigSchema = z.object({
  configVersion: z.string(),
  retentionDays: z
    .object({
      sent: z.number().int().positive().default(30),
      raw: z.number().int().positive().default(30),
      audit: z.number().int().positive().default(90),
    })
    .partial()
    .optional(),
  devices: z.array(lisDeviceConfigSchema).default([]),
  /** Connector capabilities advertised to agents (e.g. match.labOrderId). */
  capabilities: z.array(z.string()).default([]),
  connector: z
    .object({
      id: z.string(),
      name: z.string(),
    })
    .optional(),
  /** v0.4.6 stage-1 instrument send policy snapshot for machine config readers. */
  sendPolicy: lisSendPolicySnapshotSchema.optional(),
  policy: z
    .object({
      /** Legacy v0.3.2 — ignore when unmatchedAutoArchiveHours is set. */
      unmatchedAutoArchiveDays: z.number().int().min(1).max(365),
      /** Legacy v0.3.2 — ignore when unmatchedLocalRetentionDays is set. */
      unmatchedRetentionDays: z.number().int().min(1).max(365),
      highlightHours: z.number().int().min(1).max(720),
      /** v0.4.1 active: auto-archive open unmatched without ID after N hours (default 72). */
      unmatchedAutoArchiveHours: z.number().int().min(1).max(720),
      /** v0.4.1 active: local connector archive/journal purge days (default 30). */
      unmatchedLocalRetentionDays: z.number().int().min(1).max(365),
      unmatchedArchiveOnCheckout: z.boolean(),
      /** v0.4.3: hours after departure before checkout archive (default 24). */
      unmatchedCheckoutGraceHours: z.number().int().min(0).max(168),
    })
    .partial()
    .optional(),
});
export type LisConfig = z.infer<typeof lisConfigSchema>;

export const lisHeartbeatRequestSchema = z.object({
  appVersion: z.string().min(1).max(64),
  /** Alias used by update flow; same as appVersion when set. */
  version: z.string().min(1).max(64).optional(),
  /** Config version (etag) currently applied by the agent. */
  configVersion: z.string().max(64).optional(),
  /** Last local update state for admin visibility. */
  updateStatus: z.enum(["idle", "available", "downloading", "ready", "started", "success", "rolled_back", "failed"]).optional(),
  devices: z
    .array(
      z.object({
        id: z.string(),
        lastMessageAt: z.string().datetime({ offset: true }).optional(),
        state: z.string().optional(),
        lastError: z.string().max(500).optional(),
      }),
    )
    .default([]),
  queueDepth: z.number().int().nonnegative().default(0),
  printer: z
    .object({
      name: z.string().optional(),
      language: z.enum(["TSPL", "ZPL", "ESCPOS"]).optional(),
      state: z.string().optional(),
    })
    .optional(),
});
export type LisHeartbeatRequest = z.infer<typeof lisHeartbeatRequestSchema>;

export const lisHeartbeatResponseSchema = z.object({
  serverTime: z.string(),
  configVersion: z.string(),
  commands: z.array(z.object({ type: z.string(), payload: z.unknown().optional() })).default([]),
});
export type LisHeartbeatResponse = z.infer<typeof lisHeartbeatResponseSchema>;

export const lisWorklistTestSchema = z.object({
  analyteCode: z.string(),
  serviceCode: z.string().optional(),
  deviceCodes: z.record(z.string(), z.string()).default({}),
});

/** Worklist item intentionally omits patient full name (PII minimization). */
export const lisWorklistItemSchema = z.object({
  specimenId: z.string(),
  barcode: z.string().regex(/^\d{10}$/),
  containerType: z.string(),
  containerLabel: z.string().nullish(),
  collectedAt: z.string().nullish(),
  labOrderId: z.string(),
  orderStatus: z.string(),
  patient: z.object({
    ref: z.string(),
    sex: z.string().nullish(),
    birthYear: z.number().int().nullish(),
  }),
  tests: z.array(lisWorklistTestSchema).default([]),
  updatedAt: z.string(),
  deleted: z.boolean().default(false),
});
export type LisWorklistItem = z.infer<typeof lisWorklistItemSchema>;

export const lisWorklistDeltaSchema = z.object({
  items: z.array(lisWorklistItemSchema),
  serverTime: z.string(),
});
export type LisWorklistDelta = z.infer<typeof lisWorklistDeltaSchema>;

export const lisPrintJobSchema = z.object({
  id: z.string(),
  payloadBase64: z.string().min(1),
  language: z.enum(["TSPL", "ZPL", "ESCPOS"]).default("TSPL"),
  copies: z.number().int().positive().default(1),
  specimen: z.object({
    barcode: z.string(),
    containerLabel: z.string().optional(),
  }),
});
export type LisPrintJob = z.infer<typeof lisPrintJobSchema>;

export const lisPrintJobAckSchema = z.object({
  status: z.enum(["PRINTED", "FAILED"]),
  error: z.string().max(500).optional(),
});
export type LisPrintJobAck = z.infer<typeof lisPrintJobAckSchema>;

export const lisResultLineSchema = z.object({
  deviceCode: z.string(),
  /** Optional OBX/test name from the instrument when code map is not yet resolved. */
  deviceName: z.string().max(120).optional(),
  analyteCode: z.string().optional(),
  value: z.string(),
  unit: z.string().optional(),
  refMin: z.string().optional(),
  refMax: z.string().optional(),
  flag: z.string().optional(),
  deviceFlags: z.array(z.string()).default([]),
  /** When true, `value` is already in ERA catalog units (agent converted). */
  unitConverted: z.boolean().optional(),
});

export const lisResultSetRequestSchema = z.object({
  idempotencyKey: z.string().min(16).max(128),
  deviceId: z.string().min(1),
  profileVersion: z.number().int().positive().optional(),
  kind: z.enum(["patient", "qc", "calibration"]).default("patient"),
  barcode: z.string().optional(),
  deviceSampleId: z.string().optional(),
  /** ERA patient ref code P-000001 when matching without specimen barcode. */
  patientRefCode: z
    .string()
    .regex(/^P-\d{6}$/)
    .optional(),
  observedAt: z.string().optional(),
  receivedAt: z.string(),
  match: z
    .object({
      specimenId: z.string().optional(),
      labOrderId: z.string().optional(),
      method: z.enum(["BARCODE", "MANUAL", "PATIENT_REF"]),
    })
    .optional(),
  lines: z.array(lisResultLineSchema).min(1),
  rules: z
    .array(z.object({ rule: z.string(), outcome: z.enum(["PASS", "HOLD", "REJECT"]) }))
    .default([]),
  approval: z
    .object({
      userId: z.string(),
      method: z.enum(["PIN", "PASSWORD"]),
      at: z.string(),
      verifiedOffline: z.boolean().optional(),
    })
    .nullable()
    .optional(),
  sendMode: lisSendModeSchema.optional(),
  raw: z
    .object({
      sha256: z.string(),
      protocol: z.string(),
      includeRaw: z.boolean().default(false),
    })
    .optional(),
  /** Result-set level device alarms (e.g. Mythic `ALARMS;R1;`). */
  deviceAlarms: z.array(z.string()).default([]),
  /** Optional explicit lab order for staff `device-results` channel. */
  labOrderId: z.string().optional(),
});
export type LisResultSetRequest = z.infer<typeof lisResultSetRequestSchema>;

export const lisDeviceResultsResponseSchema = z.object({
  state: lisResultSetStateSchema,
  labOrderId: z.string().nullish(),
  orderStatus: z.string().nullish(),
  appliedCodes: z.array(z.string()).default([]),
  storedCodes: z.array(z.string()).default([]),
  unrecognizedCodes: z.array(z.string()).default([]),
  publish: z.object({
    done: z.boolean(),
    reasons: z.array(z.string()).default([]),
  }),
  hasCritical: z.boolean().optional(),
  duplicate: z.boolean().optional(),
  heldReason: z.string().nullish(),
});
export type LisDeviceResultsResponse = z.infer<typeof lisDeviceResultsResponseSchema>;

/** v0.4 buffer ingest — all instrument/manual lines land in LabRawResult first. */
export const lisRawResultLineSchema = z.object({
  deviceCode: z.string().min(1).max(64),
  deviceName: z.string().max(120).optional(),
  valueRaw: z.string().min(1).max(500),
  unitRaw: z.string().max(32).optional(),
  refRaw: z.string().max(120).optional(),
  deviceFlags: z.array(z.string()).optional(),
  observedAt: z.string().datetime().optional(),
  unitConverted: z.boolean().optional(),
  analyteCode: z.string().max(64).optional(),
});

export const lisRawResultsRequestSchema = z.object({
  source: z.enum(["INSTRUMENT", "MANUAL"]).default("INSTRUMENT"),
  connectorId: z.string().optional(),
  lisDeviceId: z.string().optional(),
  deviceName: z.string().max(120).optional(),
  vendor: z.string().max(64).optional(),
  model: z.string().max(64).optional(),
  firmware: z.string().max(64).optional(),
  protocol: z.string().max(64).optional(),
  patientIdRaw: z.string().max(128).optional(),
  patientRefCode: z.string().max(64).optional(),
  sampleKey: z.string().max(128).optional(),
  labOrderId: z.string().optional(),
  idempotencyKey: z.string().min(8).max(128).optional(),
  receivedAt: z.string().datetime().optional(),
  lines: z.array(lisRawResultLineSchema).min(1).max(500),
});
export type LisRawResultsRequest = z.infer<typeof lisRawResultsRequestSchema>;

export const lisRawResultsResponseSchema = z.object({
  accepted: z.number().int().nonnegative(),
  duplicates: z.number().int().nonnegative(),
  ids: z.array(z.string()).default([]),
});
export type LisRawResultsResponse = z.infer<typeof lisRawResultsResponseSchema>;

export const lisPanelSendItemSchema = z.object({
  labOrderItemId: z.string().min(1),
  rawResultIds: z.array(z.string().min(1)).min(1).max(200),
});

export const lisPanelSendRequestSchema = z.object({
  idempotencyKey: z.string().min(8).max(128),
  allowPartial: z.boolean().default(false),
  items: z.array(lisPanelSendItemSchema).min(1).max(100),
});
export type LisPanelSendRequest = z.infer<typeof lisPanelSendRequestSchema>;

export const lisPanelSendResponseSchema = z.object({
  sent: z.array(z.object({ labOrderItemId: z.string(), codes: z.array(z.string()) })).default([]),
  alreadySent: z
    .array(z.object({ labOrderItemId: z.string(), codes: z.array(z.string()) }))
    .default([]),
  rejected: z
    .array(
      z.object({
        rawResultId: z.string(),
        code: z.string(),
        reason: z.string(),
      }),
    )
    .default([]),
});
export type LisPanelSendResponse = z.infer<typeof lisPanelSendResponseSchema>;

export const lisPanelCorrectRequestSchema = z.object({
  rawResultId: z.string().min(1),
  labResultId: z.string().min(1),
  reason: z.string().trim().min(3).max(500),
  idempotencyKey: z.string().min(8).max(128),
});
export type LisPanelCorrectRequest = z.infer<typeof lisPanelCorrectRequestSchema>;

export const lisUnmatchedSyncEventSchema = z.object({
  kind: z.string().min(1),
  old: z.string().optional(),
  new: z.string().optional(),
  byUserId: z.string().optional(),
  at: z.string().optional(),
  comment: z.string().max(500).optional(),
});

export const lisUnmatchedSyncItemSchema = z.object({
  externalId: z.string().min(1).max(128),
  deviceName: z.string().min(1).max(120),
  pidRaw: z.string().max(128).optional(),
  pidCurrent: z.string().max(128).optional(),
  reason: z.string().min(1).max(64),
  status: z.enum(["OPEN", "CLOSED", "ARCHIVED"]),
  closeReason: z.string().max(64).optional(),
  closeComment: z.string().max(500).optional(),
  closedByUserId: z.string().optional(),
  autoArchived: z.boolean().optional(),
  firstSeenAt: z.string().optional(),
  lastSeenAt: z.string().optional(),
  events: z.array(lisUnmatchedSyncEventSchema).optional(),
});

export const lisUnmatchedSyncRequestSchema = z.object({
  installId: z.string().trim().min(8).max(128).optional(),
  items: z.array(lisUnmatchedSyncItemSchema).min(1).max(200),
});
export type LisUnmatchedSyncRequest = z.infer<typeof lisUnmatchedSyncRequestSchema>;

export const lisUnmatchedSummarySchema = z.object({
  byConnector: z.record(
    z.string(),
    z.object({
      open: z.number().int().nonnegative(),
      olderThanHours: z.number().int().nonnegative(),
      oldestAt: z.string().nullable(),
    }),
  ),
  byDevice: z.record(
    z.string(),
    z.object({
      open: z.number().int().nonnegative(),
      olderThanHours: z.number().int().nonnegative(),
      oldestAt: z.string().nullable(),
    }),
  ),
});
export type LisUnmatchedSummary = z.infer<typeof lisUnmatchedSummarySchema>;

export const lisPolicySchema = z.object({
  /** Legacy — kept for older agents; active threshold is unmatchedAutoArchiveHours. */
  unmatchedAutoArchiveDays: z.number().int().min(1).max(365),
  /** Legacy — kept for older agents; active local purge is unmatchedLocalRetentionDays. */
  unmatchedRetentionDays: z.number().int().min(1).max(365),
  highlightHours: z.number().int().min(1).max(720),
  unmatchedAutoArchiveHours: z.number().int().min(1).max(720),
  unmatchedLocalRetentionDays: z.number().int().min(1).max(365),
  unmatchedArchiveOnCheckout: z.boolean(),
  /** v0.4.3: delay after visit/discharge/checkout before archive. */
  unmatchedCheckoutGraceHours: z.number().int().min(0).max(168),
  labStabilityDefaultHours: z.number().int().min(0).max(720),
  labAutoPublishDefault: z.boolean(),
  labUnreleasedArchiveDays: z.number().int().min(1).max(365),
  sendPolicy: lisSendPolicySnapshotSchema,
});
export type LisPolicy = z.infer<typeof lisPolicySchema>;

export const lisResultSetResponseSchema = z.object({
  state: lisResultSetStateSchema,
  specimenId: z.string().nullish(),
  labOrderId: z.string().nullish(),
  orderStatus: z.string().nullish(),
  hasCritical: z.boolean().default(false),
  duplicate: z.boolean().default(false),
  heldReason: z.string().nullish(),
});
export type LisResultSetResponse = z.infer<typeof lisResultSetResponseSchema>;

export const lisStaffVerifyRequestSchema = z.object({
  staffLogin: z.string().trim().min(1).max(128),
  pin: z.string().regex(/^\d{4,8}$/),
});
export type LisStaffVerifyRequest = z.infer<typeof lisStaffVerifyRequestSchema>;

export const lisStaffVerifyResponseSchema = z.object({
  userId: z.string(),
  displayName: z.string().optional(),
  permissions: z.array(z.string()).default([]),
  verifiedOffline: z.boolean().default(false),
});
export type LisStaffVerifyResponse = z.infer<typeof lisStaffVerifyResponseSchema>;

export const lisProfileSuggestionRequestSchema = z.object({
  deviceId: z.string().optional(),
  draft: z.record(z.string(), z.unknown()),
  note: z.string().max(500).optional(),
});
export type LisProfileSuggestionRequest = z.infer<typeof lisProfileSuggestionRequestSchema>;

export const lisUpdateManifestSchema = z.object({
  version: z.string(),
  url: z.string().url(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i),
  ed25519Signature: z.string().min(1),
  minVersion: z.string().optional(),
});
export type LisUpdateManifest = z.infer<typeof lisUpdateManifestSchema>;

export const lisUpdateNotesSchema = z.object({
  az: z.string().default(""),
  ru: z.string().default(""),
  en: z.string().default(""),
});

export const lisUpdateCheckResponseSchema = z.discriminatedUnion("available", [
  z.object({ available: z.literal(false) }),
  z.object({
    available: z.literal(true),
    id: z.string(),
    version: z.string(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/i),
    size: z.number().int().nonnegative(),
    signature: z.string().min(1),
    notes: lisUpdateNotesSchema,
    mandatory: z.boolean(),
    url: z.string().min(1),
  }),
]);
export type LisUpdateCheckResponse = z.infer<typeof lisUpdateCheckResponseSchema>;

export const lisUpdateReportSchema = z.object({
  fromVersion: z.string().min(1).max(64),
  toVersion: z.string().min(1).max(64),
  status: z.enum(["started", "success", "rolled_back", "failed"]),
  error: z.string().max(1000).optional(),
});
export type LisUpdateReport = z.infer<typeof lisUpdateReportSchema>;

export const lisUpdatePublishSchema = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+([.-][A-Za-z0-9.]+)?$/),
  channel: z.enum(["stable", "beta"]).default("stable"),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i),
  size: z.number().int().positive(),
  signature: z.string().min(1),
  downloadKey: z.string().min(1).max(256),
  notes: lisUpdateNotesSchema.default({ az: "", ru: "", en: "" }),
  minVersion: z.string().optional(),
  mandatory: z.boolean().default(false),
  publish: z.boolean().default(true),
});
export type LisUpdatePublish = z.infer<typeof lisUpdatePublishSchema>;

/** Advertised by clinic 0.4.7. Absent on older servers: the connector shows a view-only board banner. */
export const LIS_CAP_BOARD_PANEL_STATUS = "board.panelStatus";
export const LIS_CAP_SEND_PANELS = "send-panels";

export const lisBoardAnalyteSchema = z.object({
  code: z.string(),
  valueType: z.enum(["NUMERIC", "QUALITATIVE"]).optional(),
  refText: z.string().nullable().optional(),
  value: z.string().nullable().optional(),
  rawResultId: z.string().nullable().optional(),
  labResultId: z.string().nullable().optional(),
});
export type LisBoardAnalyte = z.infer<typeof lisBoardAnalyteSchema>;

export const lisBoardPanelSchema = z.object({
  key: z.string().optional(),
  serviceCode: z.string().optional(),
  orderItemId: z.string().nullable().optional(),
  itemStatus: z
    .enum(["WAITING", "PARTIAL", "READY", "SENT", "SENT_PARTIAL", "NO_DEFINITION"])
    .optional(),
  sendable: z.boolean().optional(),
  expectedCount: z.number().int().nonnegative().optional(),
  receivedCount: z.number().int().nonnegative().optional(),
  laneKind: z.string().optional(),
  missingCodes: z.array(z.string()).optional(),
  analytes: z.array(lisBoardAnalyteSchema).optional(),
});
export type LisBoardPanel = z.infer<typeof lisBoardPanelSchema>;

export const lisBoardDetailSchema = z.object({
  serverCapabilities: z.array(z.string()).optional(),
  panels: z.array(lisBoardPanelSchema).optional(),
  unordered: z.array(lisBoardPanelSchema).optional(),
});
export type LisBoardDetail = z.infer<typeof lisBoardDetailSchema>;
