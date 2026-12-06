/** Fallback when ingest left no listener name and no LIS device row matches. */
export const UNKNOWN_LIS_DEVICE_DISPLAY_NAME = "Naməlum cihaz";

export type LisDeviceNameRow = {
  id: string;
  name: string;
  connectorId?: string | null;
  protocol?: string | null;
  model?: string | null;
  vendor?: string | null;
};

export type DeviceNameSource = {
  deviceName?: string | null;
  lisDeviceId?: string | null;
  vendor?: string | null;
  model?: string | null;
  protocol?: string | null;
  connectorId?: string | null;
};

function clean(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function uniqueNamed(rows: LisDeviceNameRow[]): string | null {
  if (rows.length !== 1) return null;
  const name = clean(rows[0]?.name);
  return name || null;
}

/**
 * Display name chain: row deviceName, bound LisDevice, unique connector+protocol/model,
 * then vendor+model, then the unknown label.
 */
export function resolveDeviceDisplayName(
  row: DeviceNameSource,
  devices: readonly LisDeviceNameRow[],
): string {
  const fromRow = clean(row.deviceName);
  if (fromRow) return fromRow;

  const lisId = clean(row.lisDeviceId);
  if (lisId) {
    const bound = devices.find((d) => d.id === lisId);
    const name = clean(bound?.name);
    if (name) return name;
  }

  const connectorId = clean(row.connectorId);
  if (connectorId) {
    const scoped = devices.filter((d) => clean(d.connectorId) === connectorId);
    const protocol = clean(row.protocol).toLowerCase();
    if (protocol) {
      const byProtocol = uniqueNamed(
        scoped.filter((d) => clean(d.protocol).toLowerCase() === protocol),
      );
      if (byProtocol) return byProtocol;
    }
    const model = clean(row.model).toLowerCase();
    if (model) {
      const byModel = uniqueNamed(scoped.filter((d) => clean(d.model).toLowerCase() === model));
      if (byModel) return byModel;
    }
  }

  const vendorModel = [clean(row.vendor), clean(row.model)].filter(Boolean).join(" ");
  if (vendorModel) return vendorModel;
  return UNKNOWN_LIS_DEVICE_DISPLAY_NAME;
}
