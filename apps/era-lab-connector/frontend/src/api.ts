import { ConnectorService } from '../bindings/era/lab-connector/internal/app';
import { parseBinding } from './lib/parseBinding';

export async function fetchLabOrders(filter: {
  page?: number;
  pageSize?: number;
  dateFrom?: string;
  dateTo?: string;
  q?: string;
  room?: string;
  modality?: string;
  criticalOnly?: boolean;
  status?: string;
}): Promise<{ data: any[]; total: number; page: number; pageSize: number; offline?: boolean; cachedAt?: string; error?: string; errorCode?: string }> {
  const raw = await ConnectorService.ListLabOrdersJSON(JSON.stringify({
    page: filter.page || 1,
    pageSize: filter.pageSize || 25,
    dateFrom: filter.dateFrom || '',
    dateTo: filter.dateTo || '',
    q: filter.q || '',
    room: filter.room || '',
    modality: filter.modality || '',
    criticalOnly: !!filter.criticalOnly,
    status: filter.status === 'all' ? '' : (filter.status || ''),
  }));
  const parsed = parseBinding<any>(raw);
  const data = Array.isArray(parsed?.data) ? parsed.data : [];
  const errText = parsed?.error ? String(parsed.error) : undefined;
  const offline = !!parsed?.offline;
  if (errText && data.length === 0) {
    return {
      data: [],
      total: 0,
      page: parsed?.page ?? 1,
      pageSize: parsed?.pageSize ?? 25,
      offline,
      cachedAt: parsed?.cachedAt,
      error: errText,
      errorCode: offline ? 'offline' : 'api',
    };
  }
  return {
    data,
    total: parsed?.total ?? data.length,
    page: parsed?.page ?? 1,
    pageSize: parsed?.pageSize ?? 25,
    offline,
    cachedAt: parsed?.cachedAt,
    error: errText,
    errorCode: errText ? (offline ? 'offline' : 'api') : undefined,
  };
}

export async function fetchLabs(): Promise<any[]> {
  const raw = await ConnectorService.ListLabs();
  const parsed = parseBinding<any>(raw);
  return (parsed?.connectors || parsed?.data || []) as unknown[];
}

/** Until bindings are regenerated, rules list may be empty; unmapped always from Go. */
export async function loadTestMapBundle(): Promise<{ rules: any[]; unmapped: any[] }> {
  const svc = ConnectorService as any;
  if (typeof svc.ListTestMapRulesJSON === 'function') {
    const raw = await svc.ListTestMapRulesJSON();
    const parsed = parseBinding<{ rules?: unknown[]; unmapped?: unknown[] }>(raw);
    return { rules: parsed?.rules || [], unmapped: parsed?.unmapped || [] };
  }
  const unmapped = (await ConnectorService.ListUnmappedTests()) || [];
  return { rules: [], unmapped };
}

export async function deleteTestMapRule(device: string, match: string, code: string) {
  const svc = ConnectorService as any;
  if (typeof svc.DeleteTestMapRule === 'function') {
    return svc.DeleteTestMapRule(device, match, code);
  }
  return { ok: false, code: 'bindings_stale' };
}

export { ConnectorService };
