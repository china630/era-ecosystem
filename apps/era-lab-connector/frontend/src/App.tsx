import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { WML } from '@wailsio/runtime';
import { ConnectorService } from '../bindings/era/lab-connector/internal/app';
import { OrderWorkflowModal } from './components/OrderWorkflowModal';
import { deleteTestMapRule, fetchLabOrders, fetchLabs, loadTestMapBundle } from './api';
import type { Lang, MsgKey } from './i18n';
import { t } from './i18n';
import { UpdateBanner } from './components/UpdateBanner';
import { UpdateConfirmModal } from './components/UpdateConfirmModal';
import { AnalysesEra } from './screens/AnalysesEra';
import { AuditScreen } from './screens/Audit';
import { LabScreen } from './screens/Lab';
import { LoginScreen } from './screens/LoginScreen';
import { QueueScreen } from './screens/Queue';
import { mapLabOrdersError } from './lib/unmatchedReason';
import './ui/tokens.css';
import './ui/ui.css';
import { ToastProvider } from './ui/Toast';
import { UnmatchedScreen } from './screens/UnmatchedScreen';
import { PatientBoardScreen } from './screens/PatientBoardScreen';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';

type Screen = 'analyses' | 'patients' | 'unmatched' | 'devices' | 'settings' | 'service' | 'capture';

/** Transitional analyte hints until ListDiagnosticCatalogJSON is in Wails bindings. */
const CBC_ANALYTE_CODES = [
  'WBC', 'LYMPH%', 'MXD%', 'NEUT%', 'LYMPH#', 'MXD#', 'NEUT#',
  'RBC', 'HGB', 'HCT', 'MCV', 'MCH', 'MCHC', 'RDW-CV', 'RDW-SD',
  'PLT', 'MPV', 'PCT', 'PLT-PCT', 'PDW', 'P-LCR', 'ESR',
];

function todayYmd(tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function fmtLocal(iso: string, tz: string): string {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('ru-RU', {
      timeZone: tz,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d).replace(',', '');
  } catch {
    return iso;
  }
}

function App() {
  const [lang, setLang] = useState<Lang>('az');
  const [tz, setTz] = useState('Asia/Baku');
  const [screen, setScreen] = useState<Screen>('analyses');
  const [version, setVersion] = useState('0.4.0');
  const [updateBanner, setUpdateBanner] = useState<any>({ visible: false });
  const [updateModal, setUpdateModal] = useState(false);
  const [updateToast, setUpdateToast] = useState('');
  const [service, setService] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [session, setSession] = useState<any>(null);
  const [sessionReady, setSessionReady] = useState(false);
  /** When true, user skipped ERA login and uses capture-only UI (receive still works). */
  const [captureOnly, setCaptureOnly] = useState(false);
  const [loginForm, setLoginForm] = useState({ login: '', password: '', orgNo: '' });
  const [pairCode, setPairCode] = useState('');
  const [newLabName, setNewLabName] = useState('');
  const [eraOrders, setEraOrders] = useState<any[]>([]);
  const [eraDevices, setEraDevices] = useState<Array<{ id: string; name: string }>>([]);
  const [summary, setSummary] = useState<{ state?: string; listening?: number; total?: number; paused?: boolean }>({});
  const [patients, setPatients] = useState<any[]>([]);
  const [page, setPage] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 1 });
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [modal, setModal] = useState<any | null>(null);
  const [pauseDialog, setPauseDialog] = useState(false);
  const [pinForm, setPinForm] = useState({ open: false as false | 'change' | 'remove', current: '', next: '', repeat: '' });
  const [unmatched, setUnmatched] = useState<any[]>([]);
  const [unmatchedOpenCount, setUnmatchedOpenCount] = useState(0);
  const [diagJournal, setDiagJournal] = useState<Array<Record<string, string>>>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [captureCfg, setCaptureCfg] = useState<any>(null);
  const [packets, setPackets] = useState<any[]>([]);
  const [logTail, setLogTail] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [device, setDevice] = useState('');
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [room, setRoom] = useState('');
  const [modality, setModality] = useState('');
  const [dateFrom, setDateFrom] = useState(() => todayYmd('Asia/Baku'));
  const [dateTo, setDateTo] = useState(() => todayYmd('Asia/Baku'));
  const [idTrial, setIdTrial] = useState({ raw: '', canon: '', status: '', display: '' });
  const [msg, setMsg] = useState('');
  const [queryLive, setQueryLive] = useState('');
  const [queueCount, setQueueCount] = useState(0);
  const [queueDelivered, setQueueDelivered] = useState(0);
  const [queueAttention, setQueueAttention] = useState(0);
  const [queueItems, setQueueItems] = useState<any[]>([]);
  const [auditItems, setAuditItems] = useState<any[]>([]);
  const [auditFilter, setAuditFilter] = useState({ dateFrom: '', user: '', orderId: '' });
  const [deletePin, setDeletePin] = useState('');
  const [workflowOrderId, setWorkflowOrderId] = useState<string | null>(null);
  const [eraOffline, setEraOffline] = useState(false);
  const [eraCachedAt, setEraCachedAt] = useState('');
  const [orderBadges, setOrderBadges] = useState<Record<string, string[]>>({});
  const [showCaptureList, setShowCaptureList] = useState(false);
  const [labs, setLabs] = useState<any[]>([]);
  const [eraOrdersError, setEraOrdersError] = useState('');
  const [linkModal, setLinkModal] = useState<null | { packetId: string; patientRaw: string }>(null);
  const [linkOrders, setLinkOrders] = useState<any[]>([]);
  const [linkSelected, setLinkSelected] = useState('');
  const [linkLines, setLinkLines] = useState<any[]>([]);
  const [linkBusy, setLinkBusy] = useState(false);
  const [testMapRules, setTestMapRules] = useState<any[]>([]);
  const [testMapUnmapped, setTestMapUnmapped] = useState<any[]>([]);
  const [testMapForm, setTestMapForm] = useState({ device: 'mythic', match: '', code: '', era: '' });
  const [codeMapModal, setCodeMapModal] = useState<null | { device: string; deviceCode: string }>(null);
  const [codeMapForm, setCodeMapForm] = useState({ analyteCode: '', serviceCode: 'LAB-CBC', unitFactor: '' });
  const [analyteCatalogOptions, setAnalyteCatalogOptions] = useState<string[]>(CBC_ANALYTE_CODES);
  const [serviceCatalogOptions, setServiceCatalogOptions] = useState<string[]>(['LAB-CBC']);
  const [analyteCatalogBinding, setAnalyteCatalogBinding] = useState(false);
  const [captureEffectiveInfo, setCaptureEffectiveInfo] = useState<{
    path?: string;
    examplePath?: string;
    exists?: boolean;
  } | null>(null);
  const [idTrialErr, setIdTrialErr] = useState('');

  const tr = useCallback((k: MsgKey) => t(lang, k), [lang]);
  const isLoggedIn = !!(session && (session.loggedIn === true || (session as any).LoggedIn === true));

  useEffect(() => {
    const id = window.setTimeout(() => setQuery(queryLive), 250);
    return () => window.clearTimeout(id);
  }, [queryLive]);

  const pinMsg = (code?: string) => {
    if (code === 'wrong_pin') return tr('pinWrong');
    if (code === 'pin_locked') return tr('pinLocked');
    if (code === 'pin_mismatch') return tr('pinMismatch');
    if (code === 'invalid_pin') return tr('pinInvalid');
    return code || '';
  };

  const askPause = () => {
    if (summary.paused) {
      void ConnectorService.ResumeReceiving().then(() => refresh());
      return;
    }
    setPauseDialog(true);
  };

  const resolvePause = (confirmed: boolean) => {
    setPauseDialog(false);
    void ConnectorService.ResolvePauseConfirm(confirmed).then(() => refresh());
  };

  const refresh = useCallback(async () => {
    try {
      // Session first so login gate never waits on slower list calls.
      let sess: any = { loggedIn: false };
      try {
        sess = (await ConnectorService.Session()) ?? { loggedIn: false };
      } catch {
        sess = { loggedIn: false };
      }
      setSession(sess);
      setSessionReady(true);
      if (sess?.loggedIn) setCaptureOnly(false);

      const [sum, st, cfg, act, pinOn, pausePend, qsum] = await Promise.all([
        ConnectorService.GetStatusSummary(),
        ConnectorService.GetSettings(),
        ConnectorService.GetCaptureConfig(),
        ConnectorService.ServiceActive(),
        ConnectorService.HasServicePIN(),
        ConnectorService.PauseConfirmPending(),
        ConnectorService.QueueSummary().catch(() => ({ pending: 0, delivered: 0, attention: 0 })),
      ]);
      setSummary(sum ?? {});
      setHasPin(!!pinOn);
      setQueueCount((qsum as any)?.pending ?? 0);
      setQueueDelivered((qsum as any)?.delivered ?? 0);
      setQueueAttention((qsum as any)?.attention ?? 0);
      if (sess && !loginForm.login) {
        setLoginForm((f) => ({
          ...f,
          login: (st as any)?.era?.login || f.login,
          orgNo: sess.orgNo || (st as any)?.era?.orgNo || f.orgNo,
        }));
      }
      if (pausePend) setPauseDialog(true);
      if (st) {
        setSettings(st);
        if (st.language) setLang(st.language as Lang);
        if (st.timezone) setTz(st.timezone);
        if (st.listPageSize) setPage((p) => ({ ...p, pageSize: st.listPageSize }));
        if ((st as any)?.era?.login || (st as any)?.era?.orgNo) {
          setLoginForm((f) => ({
            ...f,
            login: f.login || (st as any).era?.login || '',
            orgNo: f.orgNo || (st as any).era?.orgNo || '',
          }));
        }
      }
      if (sess?.loggedIn) {
        try {
          const pageRes = await fetchLabOrders({
            page: page.page,
            pageSize: page.pageSize || 25,
            dateFrom,
            dateTo,
            q: query,
            room,
            modality,
            criticalOnly,
            status: status === 'all' ? '' : status,
          });
          setEraOrders(pageRes.data);
          setEraOffline(!!pageRes.offline);
          setEraCachedAt(pageRes.cachedAt || '');
          setEraOrdersError(mapLabOrdersError(pageRes.error, tr, pageRes.offline, pageRes.cachedAt));
          setPage((p) => ({
            ...p,
            page: pageRes.page,
            total: pageRes.total,
            totalPages: Math.max(1, Math.ceil((pageRes.total || 0) / (pageRes.pageSize || p.pageSize || 25))),
            pageSize: pageRes.pageSize || p.pageSize,
          }));
        } catch (e: any) {
          setEraOffline(true);
          setEraOrdersError(mapLabOrdersError(String(e?.message || e), tr, true, eraCachedAt));
        }
      }
      if (sess?.paired) {
        try {
          const cfgRaw = await ConnectorService.GetEraConfigCachedJSON();
          const cfg = typeof cfgRaw === 'string' ? JSON.parse(cfgRaw) : cfgRaw;
          const raw = cfg?.raw && (typeof cfg.raw === 'string' ? JSON.parse(cfg.raw) : cfg.raw);
          const devices = raw?.devices || cfg?.devices || [];
          if (Array.isArray(devices)) {
            setEraDevices(devices.map((d: any) => ({ id: d.id, name: d.name || d.id })));
          }
        } catch {
          /* ignore */
        }
      }
      setCaptureCfg(cfg);
      setService(!!act);
      const filter = {
        query,
        status: status === 'all' ? '' : status,
        dateFrom,
        dateTo,
        device,
        criticalOnly,
        page: page.page,
        pageSize: page.pageSize,
        timezone: st?.timezone || tz,
      };
      const pg = await ConnectorService.ListPatients(filter as any);
      setPatients(pg?.items ?? []);
      if (!sess?.loggedIn) {
        setPage((p) => ({
          ...p,
          page: pg?.page ?? 1,
          total: pg?.total ?? 0,
          totalPages: pg?.totalPages ?? 1,
          pageSize: pg?.pageSize ?? p.pageSize,
        }));
      }
      const um = await ConnectorService.ListUnmatched();
      setUnmatched(um?.items ?? []);
      try {
        const umSum = await ConnectorService.UnmatchedSummary();
        setUnmatchedOpenCount(Number(umSum?.open ?? 0));
      } catch {
        setUnmatchedOpenCount(0);
      }
      setDevices((await ConnectorService.ListDevices()) ?? []);
      if (act) {
        setPackets((await ConnectorService.ListPackets()) ?? []);
        setLogTail((await ConnectorService.TailLog(20000)) ?? '');
      }
    } catch {
      /* Still force login gate: Session may have failed if old exe / bindings. */
      setSessionReady(true);
      setSession((prev: any) => prev ?? { loggedIn: false });
    }
  }, [query, status, dateFrom, dateTo, device, criticalOnly, room, modality, page.page, page.pageSize, tz]);

  useEffect(() => {
    ConnectorService.Version().then(setVersion).catch(() => undefined);
    WML.Reload();
    void refresh();
    const pullUpdate = () => {
      void (ConnectorService as any).GetUpdateBanner?.().then((b: any) => setUpdateBanner(b ?? { visible: false })).catch(() => undefined);
      void (ConnectorService as any).GetUpdateToastJSON?.().then((raw: any) => {
        try {
          const j = typeof raw === 'string' ? JSON.parse(raw) : raw;
          if (j?.toast === 'installed') setUpdateToast(`${tr('updateInstalled')} v${j.version || ''}`);
          if (j?.toast === 'rolled_back') setUpdateToast(tr('updateRolledBack'));
        } catch { /* ignore */ }
      }).catch(() => undefined);
    };
    pullUpdate();
    const fast = window.setInterval(() => {
      void ConnectorService.GetStatusSummary().then((sum) => setSummary(sum ?? {}));
      void ConnectorService.QueueSummary().then((q) => {
        setQueueCount((q as any)?.pending ?? 0);
        setQueueDelivered((q as any)?.delivered ?? 0);
        setQueueAttention((q as any)?.attention ?? 0);
      }).catch(() => undefined);
      void ConnectorService.PauseConfirmPending().then((p) => { if (p) setPauseDialog(true); }).catch(() => undefined);
      pullUpdate();
    }, 2000);
    const orders = window.setInterval(() => {
      if (isLoggedIn) void refresh();
    }, 30000);
    return () => {
      window.clearInterval(fast);
      window.clearInterval(orders);
    };
  }, [refresh, isLoggedIn, tr]);

  useEffect(() => {
    if (screen !== 'settings' || !session?.paired) return;
    void ConnectorService.RefreshEraConfig()
      .then(() => ConnectorService.GetEraConfigCachedJSON())
      .then((cfgRaw) => {
        const cfg = typeof cfgRaw === 'string' ? JSON.parse(cfgRaw) : cfgRaw;
        const raw = cfg?.raw && (typeof cfg.raw === 'string' ? JSON.parse(cfg.raw) : cfg.raw);
        const devices = raw?.devices || [];
        if (Array.isArray(devices)) {
          setEraDevices(devices.map((d: any) => ({ id: d.id, name: d.name || d.id })));
        }
      })
      .catch(() => undefined);
  }, [screen, session?.paired]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModal(null);
        if (pauseDialog) resolvePause(false);
        setPinForm({ open: false, current: '', next: '', repeat: '' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pauseDialog]);

  const chip = useMemo(() => {
    if (summary.paused) return tr('chip_paused');
    if (summary.state === 'degraded' || summary.state === 'error') return tr('chip_error');
    return tr('chip_active');
  }, [summary, tr]);

  const resetFilters = () => {
    const d = todayYmd(tz);
    setQuery('');
    setQueryLive('');
    setStatus('all');
    setDevice('');
    setCriticalOnly(false);
    setRoom('');
    setModality('');
    setDateFrom(d);
    setDateTo(d);
    setPage((p) => ({ ...p, page: 1 }));
  };

  const openPanel = async (patientId: string, panelCode: string, receivedAt: string, hasRepeat?: boolean) => {
    const day = receivedAt ? fmtLocal(receivedAt, tz).slice(0, 10).split('.').reverse().join('-') : '';
    // backend expects YYYY-MM-DD in timezone — derive via ISO day helper
    let ymd = '';
    try {
      ymd = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(receivedAt));
    } catch {
      ymd = day;
    }
    const detail = await ConnectorService.GetPanelDetail(patientId, panelCode, ymd);
    setModal({ ...(detail as object), hasRepeat: !!(hasRepeat || (detail as any)?.hasRepeat) });
  };

  const saveSettings = async () => {
    if (!settings || !captureCfg) return;
    const digits = Number(settings.idRule?.digits ?? 6);
    if (!Number.isFinite(digits) || digits < 4 || digits > 12) {
      setMsg(tr('idDigitsRange'));
      return;
    }
    if (service) {
      for (const l of captureCfg.listeners || []) {
        if (l?.name) {
          try {
            await ConnectorService.MarkListenerOverride(l.name);
          } catch { /* ignore */ }
        }
      }
    }
    const res = await ConnectorService.SaveSettings(settings, captureCfg);
    setMsg(res.ok ? tr('save') : JSON.stringify(res.errors));
    if (res.ok) await refresh();
  };

  const roleLabel = (role?: string) => {
    if (!role) return '';
    const key = `role_${role}` as MsgKey;
    const human = tr(key);
    return human !== key ? human : role;
  };

  const nav: { id: Screen; key: MsgKey; badge?: number }[] = [
    { id: 'analyses', key: 'nav_analyses' },
    { id: 'patients', key: 'nav_patients' },
    { id: 'unmatched', key: 'nav_unmatched', badge: unmatchedOpenCount || undefined },
    { id: 'devices', key: 'nav_devices' },
    { id: 'settings', key: 'nav_settings' },
  ];

  useEffect(() => {
    if (!isLoggedIn || !eraOrders.length) {
      setOrderBadges({});
      return;
    }
    let cancelled = false;
    void (async () => {
      const next: Record<string, string[]> = {};
      const push = (id: string, label: string) => {
        if (!id) return;
        const cur = next[id] || [];
        if (!cur.includes(label)) next[id] = [...cur, label];
      };
      for (const o of eraOrders) {
        const ref = o.patientRef?.refCode || '';
        const local = patients.find((p) => p.displayCode === ref || p.patientId === ref.replace(/^P-/i, ''));
        if (local) {
          push(o.id, tr('badgeDeviceResult'));
          if ((local.panels || []).some((pan: { hasRepeat?: boolean }) => pan.hasRepeat)) {
            push(o.id, tr('repeat'));
          }
        }
      }
      try {
        const raw = await ConnectorService.ListQueueJSON();
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        for (const q of parsed?.items || []) {
          const id = q.labOrderId;
          if (!id) continue;
          if (q.status === 'DELIVERED' || q.status === 'DELIVERED_PARTIAL') push(id, tr('badgeSent'));
          else if (q.status === 'HELD') push(id, tr('badgeUnmatched'));
          else if (q.status === 'FAILED_PERMANENT') push(id, tr('badgeError'));
          else if (q.status === 'PENDING' || q.status === 'SENDING' || q.status === 'WAITING_SESSION' || q.status === 'WAITING_NETWORK') {
            push(id, tr('badgeQueued'));
          }
        }
      } catch { /* ignore */ }
      if (!cancelled) setOrderBadges(next);
    })();
    return () => { cancelled = true; };
  }, [eraOrders, patients, isLoggedIn, tr, queueCount]);

  useEffect(() => {
    if (screen !== 'settings' || !isLoggedIn) return;
    void fetchLabs().then(setLabs).catch(() => setLabs([]));
  }, [screen, isLoggedIn]);

  useEffect(() => {
    if (screen !== 'service' || !service) return;
    void (async () => {
      try {
        const raw = await ConnectorService.ListDiagnosticJournalJSON();
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        setDiagJournal(Array.isArray(parsed) ? parsed : []);
      } catch {
        setDiagJournal([]);
      }
    })();
  }, [screen, service, packets.length]);

  useEffect(() => {
    if (screen !== 'settings') {
      setCaptureEffectiveInfo(null);
      return;
    }
    void ConnectorService.EffectiveCaptureInfo()
      .then((info) => setCaptureEffectiveInfo(info as typeof captureEffectiveInfo))
      .catch(() => setCaptureEffectiveInfo(null));
  }, [screen]);

  useEffect(() => {
    if (!codeMapModal) return;
    void ConnectorService.ListDiagnosticCatalogJSON()
      .then((raw) => {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const codes = new Set<string>();
        const services = new Set<string>(['LAB-CBC']);
        for (const p of (parsed as any)?.panels || []) {
          for (const c of p?.tests || []) {
            if (typeof c === 'string' && c.trim()) codes.add(c.trim());
          }
          const sc = typeof p === 'string' ? p : p?.code;
          if (typeof sc === 'string' && sc.trim()) services.add(sc.trim());
        }
        for (const a of (parsed as any)?.analytes || []) {
          const c = typeof a === 'string' ? a : a?.code;
          if (typeof c === 'string' && c.trim()) codes.add(c.trim());
        }
        for (const s of (parsed as any)?.services || []) {
          const c = typeof s === 'string' ? s : s?.code;
          if (typeof c === 'string' && c.trim()) services.add(c.trim());
        }
        if (codes.size > 0) {
          setAnalyteCatalogBinding(true);
          setAnalyteCatalogOptions(Array.from(codes).sort());
        } else {
          setAnalyteCatalogBinding(false);
          setAnalyteCatalogOptions(CBC_ANALYTE_CODES);
        }
        setServiceCatalogOptions(Array.from(services).sort());
      })
      .catch(() => {
        setAnalyteCatalogBinding(false);
        setAnalyteCatalogOptions(CBC_ANALYTE_CODES);
        setServiceCatalogOptions(['LAB-CBC']);
      });
  }, [codeMapModal]);

  useEffect(() => {
    if (screen !== 'service' || !service) return;
    void loadTestMapBundle().then((b) => {
      setTestMapRules(b.rules);
      setTestMapUnmapped(b.unmapped);
    }).catch(() => undefined);
  }, [screen, service, packets.length]);

  const openLinkOrder = async (patientRaw: string, packetId: string) => {
    setLinkModal({ packetId, patientRaw });
    setLinkSelected('');
    setLinkBusy(true);
    try {
      const q = patientRaw.trim();
      const pageRes = await fetchLabOrders({ q, pageSize: 50, dateFrom, dateTo });
      setLinkOrders(pageRes.data);
      setEraOrdersError(mapLabOrdersError(pageRes.error, tr, pageRes.offline, pageRes.cachedAt));
      const dlRaw = await ConnectorService.LocalDeviceLinesJSON(q);
      const lines = typeof dlRaw === 'string' ? JSON.parse(dlRaw) : dlRaw;
      setLinkLines(Array.isArray(lines) ? lines : []);
    } finally {
      setLinkBusy(false);
    }
  };

  const showLogin = !isLoggedIn && !captureOnly;
  if (showLogin) {
    return (
      <LoginScreen
        tr={tr}
        version={version}
        loading={!sessionReady}
        loginForm={loginForm}
        setLoginForm={setLoginForm}
        msg={msg}
        onLogin={async () => {
          try {
            const res = await ConnectorService.Login(loginForm.login, loginForm.password, loginForm.orgNo);
            setLoginForm({ ...loginForm, password: '' });
            if (res?.ok) {
              setCaptureOnly(false);
              await refresh();
              try {
                const umSum = await ConnectorService.UnmatchedSummary();
                const open = Number(umSum?.open ?? 0);
                if (open > 0) setMsg(tr('unmatchedOpenToast').replace('{count}', String(open)));
              } catch { /* ignore */ }
            } else {
              setMsg(res?.message || res?.code || 'error');
            }
          } catch (e: any) {
            setMsg(String(e?.message || e || 'login failed'));
          }
        }}
        onClearOrg={() => {
          void ConnectorService.ClearOrgPref();
          setLoginForm({ ...loginForm, orgNo: '' });
        }}
        onCaptureOnly={() => setCaptureOnly(true)}
      />
    );
  }

  return (
    <ToastProvider copyLabel={tr('btn.copy')}>
    <div className="shell">
      <aside className="nav">
        <div className="brand">{tr('appTitle')}</div>
        {session?.fullName ? (
          <div className="user-card">
            <div className="user-card-name">{session.fullName}</div>
            <div className="user-card-role">{roleLabel(session.role)}</div>
          </div>
        ) : null}
        {nav.map((n) => (
          <Button key={n.id} type="button" className={screen === n.id ? 'active' : ''} onClick={() => setScreen(n.id)}>
            {tr(n.key)}
            {n.badge ? <span className="badge">{n.badge}</span> : null}
          </Button>
        ))}
        <div className="nav-bottom">
          <Button
            type="button"
            onClick={async () => {
              const first = await ConnectorService.ServiceUnlock('');
              if (first?.ok) {
                setService(true);
                setScreen('service');
                return;
              }
              const pin = window.prompt(tr('pinPrompt')) || '';
              const res = await ConnectorService.ServiceUnlock(pin);
              if (res?.ok) {
                setService(true);
                setScreen('service');
              } else {
                setMsg(pinMsg(res?.code));
              }
            }}
          >
            {tr('nav_service')}
          </Button>
          {isLoggedIn ? (
            <Button type="button" onClick={async () => { await ConnectorService.Logout(); setCaptureOnly(false); setMsg(''); await refresh(); }}>{tr('signOut')}</Button>
          ) : (
            <Button type="button" onClick={() => setCaptureOnly(false)}>{tr('signIn')}</Button>
          )}
          <div className="ver">
            v{version}{service ? ` · ${tr('serviceBadge')}` : ''}{session?.paired ? ' · lab' : ''}
            {queueDelivered ? ` · ${tr('queueDelivered')}: ${queueDelivered}` : ''}
            {queueCount ? ` · ${tr('queueCount')}: ${queueCount}` : ''}
            {queueAttention ? ` · ${tr('queueAttention')}: ${queueAttention}` : ''}
            {unmatchedOpenCount ? ` · ${tr('nav_unmatched')}: ${unmatchedOpenCount}` : ''}
          </div>
        </div>
      </aside>
      <main className="main">
        <UpdateBanner
          tr={tr}
          lang={lang}
          banner={updateBanner}
          onDismiss={() => { void (ConnectorService as any).DismissUpdateBanner?.().then(() => setUpdateBanner((b: any) => ({ ...b, visible: false }))); }}
          onUpdate={() => setUpdateModal(true)}
          onNotes={() => {
            const n = lang === 'ru' ? updateBanner.notesRu : lang === 'en' ? updateBanner.notesEn : updateBanner.notesAz;
            window.alert(n || updateBanner.version || '');
          }}
        />
        {updateToast ? <p className="toast ok">{updateToast}</p> : null}
        <UpdateConfirmModal
          tr={tr}
          version={updateBanner.version || ''}
          open={updateModal}
          onClose={() => setUpdateModal(false)}
          onApplied={() => { setUpdateModal(false); setUpdateToast(tr('updateApplying')); }}
        />
        {summary.paused ? (
          <div className="pause-banner" role="status">
            <span>{tr('pauseBanner')}</span>
            <Button type="button" onClick={() => void ConnectorService.ResumeReceiving().then(() => refresh())}>{tr('resume')}</Button>
          </div>
        ) : null}
        {unmatchedOpenCount > 0 ? (
          <div className="pause-banner" role="status">
            <span>{tr('unmatchedOpenBanner').replace('{count}', String(unmatchedOpenCount))}</span>
            <Button type="button" onClick={() => setScreen('unmatched')}>{tr('nav_unmatched')}</Button>
          </div>
        ) : null}
        <header className="top">
          <h1>{tr(
            screen === 'analyses' ? 'nav_analyses'
              : screen === 'patients' ? 'nav_patients'
                : screen === 'unmatched' ? 'nav_unmatched'
                  : screen === 'devices' ? 'nav_devices'
                    : screen === 'settings' ? 'nav_settings'
                      : 'nav_service',
          )}</h1>
          <div className="top-right">
            <div className="lang">
              {(['az', 'ru', 'en'] as Lang[]).map((l) => (
                <Button
                  key={l}
                  type="button"
                  className={lang === l ? 'on' : ''}
                  onClick={async () => {
                    setLang(l);
                    await ConnectorService.SetLanguage(l);
                    if (settings) {
                      const next = { ...settings, language: l };
                      setSettings(next);
                      await ConnectorService.SaveSettings(next, captureCfg ?? { listeners: [] });
                    }
                  }}
                >
                  {l.toUpperCase()}
                </Button>
              ))}
            </div>
            <span className={`chip st-${summary.state || 'running'}`}>{chip}</span>
            {queueDelivered ? <span className="chip">{tr('queueDelivered')}: {queueDelivered}</span> : null}
            {queueCount ? <span className="chip">{tr('queueCount')}: {queueCount}</span> : null}
            {queueAttention ? <span className="chip warn">{tr('queueAttention')}: {queueAttention}</span> : null}
            <span className="badge-ro">{tr('receiveOnly')}</span>
            <Button type="button" onClick={() => void refresh()}>{tr('refresh')}</Button>
          </div>
        </header>

        {queueAttention > 0 ? (
          <div className="pause-banner queue-attention" role="alert">
            <span>{tr('queueAttention')}: {queueAttention}</span>
          </div>
        ) : null}

        {screen === 'analyses' && isLoggedIn ? (
          <>
            <AnalysesEra
              tr={tr}
              orders={eraOrders}
              offline={eraOffline}
              cachedAt={eraCachedAt}
              queryLive={queryLive}
              setQueryLive={setQueryLive}
              room={room}
              setRoom={setRoom}
              modality={modality}
              setModality={setModality}
              status={status}
              setStatus={setStatus}
              dateFrom={dateFrom}
              setDateFrom={setDateFrom}
              dateTo={dateTo}
              setDateTo={setDateTo}
              criticalOnly={criticalOnly}
              setCriticalOnly={setCriticalOnly}
              onReset={resetFilters}
              onOpen={(id) => setWorkflowOrderId(id)}
              onRefresh={() => void refresh()}
              page={page}
              setPage={setPage}
              badges={orderBadges}
              apiError={eraOrdersError}
              fmtLocal={fmtLocal}
              tz={tz}
            />
            <div className="row" style={{ marginTop: 8 }}>
              <Button type="button" onClick={() => setShowCaptureList((v) => !v)}>
                {showCaptureList ? '▾' : '▸'} {tr('receiveOnly')}
              </Button>
            </div>
          </>
        ) : null}

        {screen === 'analyses' && (!isLoggedIn || showCaptureList) ? (
          <section className="card">
            {!isLoggedIn ? <p className="muted">{tr('captureOnlyLink')}</p> : null}
            <div className="filters">
              <input value={queryLive} onChange={(e) => setQueryLive(e.target.value)} placeholder={tr('searchPh')} />
              <select value={device} onChange={(e) => setDevice(e.target.value)}>
                <option value="">{tr('deviceAll')}</option>
                <option value="mindray">Mindray BS</option>
                <option value="mythic">Mythic 18</option>
                <option value="finecare">Finecare FS-114</option>
              </select>
              <Button type="button" onClick={resetFilters}>{tr('reset')}</Button>
            </div>
            {patients.length === 0 ? (
              <p className="empty">{tr('emptyAnalyses')}</p>
            ) : (
              <table className="grid">
                <thead>
                  <tr>
                    <th />
                    <th>{tr('col_patient')}</th>
                    <th>{tr('col_panels')}</th>
                    <th>{tr('col_date')}</th>
                  </tr>
                </thead>
                <tbody>
                  {patients.map((p) => (
                    <Fragment key={p.patientId}>
                      <tr className="patient" onClick={() => setExpanded((e) => ({ ...e, [p.patientId]: !e[p.patientId] }))}>
                        <td>{expanded[p.patientId] ? '▾' : '▸'}</td>
                        <td title={tr('nameHint')}>
                          <strong>{p.fullName || p.displayCode}</strong>
                          {p.fullName ? <span className="muted"> {p.displayCode}</span> : null}
                          {p.hasCritical ? <span className="dot red" /> : null}
                          {(p.panels || []).some((pan: { hasRepeat?: boolean }) => pan.hasRepeat)
                            ? <span className="tag">{tr('repeat')}</span>
                            : null}
                        </td>
                        <td>{p.panelCount}</td>
                        <td>{fmtLocal(p.lastAt, tz)}</td>
                      </tr>
                      {expanded[p.patientId]
                        ? (p.panels || []).map((pan: any) => (
                            <tr key={`${p.patientId}-${pan.panelCode}-${pan.receivedAt}`} className="panel-row" onClick={() => void openPanel(p.patientId, pan.panelCode, pan.receivedAt, pan.hasRepeat)}>
                              <td />
                              <td colSpan={1}>
                                {pan.panelTitle} <span className="muted">{pan.accepted}/{pan.total}</span>
                                {pan.hasRepeat ? <span className="tag">{tr('repeat')}</span> : null}
                              </td>
                              <td>
                                <span className="dot yellow" /> {tr('statusReceived')}
                              </td>
                              <td>
                                {(pan.devices || []).join(', ')} · {fmtLocal(pan.receivedAt, tz)}
                                <Button type="button" variant="ghost" className="icon" aria-label={tr('eyeOpen')} title={tr('eyeOpen')} onClick={() => { void openPanel(p.patientId, pan.panelCode, pan.receivedAt, pan.hasRepeat); }}>
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2980B9" strokeWidth="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12Z"/><circle cx="12" cy="12" r="3"/></svg>
                                </Button>
                              </td>
                            </tr>
                          ))
                        : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        ) : null}

        {screen === 'patients' && (
          <PatientBoardScreen tr={tr} isLoggedIn={isLoggedIn} paired={!!session?.paired} />
        )}

        {screen === 'unmatched' && (
          <UnmatchedScreen
            rows={unmatched}
            tr={tr}
            tz={tz}
            fmtLocal={fmtLocal}
            onRefresh={refresh}
            setRows={(fn) => setUnmatched(fn)}
            onLinkOrder={(patientRaw, packetId) => void openLinkOrder(patientRaw, packetId)}
          />
        )}

        {screen === 'devices' && (
          <div className="cards">
            {['mindray', 'mythic', 'finecare'].map((dev) => {
              const list = devices.filter((d) => String(d.device).toLowerCase().includes(dev));
              if (!list.length) return null;
              const title = dev === 'mindray' ? 'Mindray BS' : dev === 'mythic' ? 'Mythic 18' : 'Finecare FS-114';
              return (
                <div key={dev} className="card device">
                  <h3>{title}</h3>
                  {list.map((d) => (
                    <div key={d.name} className="dev-line">
                      <span className={`dot ${d.status === 'error' ? 'red' : d.status === 'paused' ? 'yellow' : 'green'}`} />
                      {d.name} · {d.addr} · {d.status === 'connected' || d.lastControlAt ? tr('deviceOnline') : d.status}
                      {d.lastControlAt ? ` · ${tr('lastStartup')}: ${fmtLocal(d.lastControlAt, tz)}${d.lastControlKind ? ` (${d.lastControlKind})` : ''}` : ''}
                      {d.clockSuspect ? ` · ${tr('clockSuspect')}` : ''}
                      <div className="muted">{d.lastError || ''}</div>
                    </div>
                  ))}
                  <div className="row">
                    <Button type="button" onClick={askPause}>
                      {summary.paused ? tr('resume') : tr('pause')}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {screen === 'settings' && settings && (
          <section className="card settings">
            {!hasPin ? <p className="warn">{tr('pinLess')}</p> : <p className="muted">{tr('pinConfigured')}</p>}
            <div className="row">
              <Button type="button" onClick={() => setPinForm({ open: 'change', current: '', next: '', repeat: '' })}>{tr('changePin')}</Button>
              {hasPin ? (
                <Button type="button" onClick={() => setPinForm({ open: 'remove', current: '', next: '', repeat: '' })}>{tr('removePin')}</Button>
              ) : null}
            </div>
            <LabScreen
              tr={tr}
              session={session}
              pairCode={pairCode}
              setPairCode={setPairCode}
              newLabName={newLabName}
              setNewLabName={setNewLabName}
              labs={labs}
              onRefresh={() => {
                void fetchLabs().then(setLabs).catch(() => setLabs([]));
                void refresh();
              }}
              setMsg={setMsg}
            />
            {eraOrders.length ? <p className="muted">{tr('eraOrdersLoaded')}: {eraOrders.length}</p> : null}
            <h3>{tr('general')}</h3>
            {captureEffectiveInfo?.path ? (
              <div className="muted capture-effective">
                <p>
                  {tr('captureEffectivePath')}: <code className="mono-inline">{captureEffectiveInfo.path}</code>
                  {captureEffectiveInfo.exists === false && captureEffectiveInfo.examplePath
                    ? ` · ${captureEffectiveInfo.examplePath}`
                    : ''}
                </p>
                <p>{tr('captureEffectiveNote')}</p>
              </div>
            ) : null}
            <label>{tr('language')}
              <select value={settings.language} onChange={(e) => setSettings({ ...settings, language: e.target.value })}>
                <option value="az">AZ</option><option value="ru">RU</option><option value="en">EN</option>
              </select>
            </label>
            <label>{tr('timezone')}
              <input value={settings.timezone} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} />
            </label>
            <Checkbox label={tr('autostart')} checked={!!settings.autostart} onCheckedChange={(checked) => setSettings({ ...settings, autostart: checked })} />
            <Checkbox label={tr('startMin')} checked={!!settings.startMinimized} onCheckedChange={(checked) => setSettings({ ...settings, startMinimized: checked })} />
            <h3>{tr('listeners')}</h3>
            <table className="grid">
              <thead>
                <tr>
                  <th>{tr('th_name')}</th>
                  <th>{tr('th_device')}</th>
                  <th>{tr('th_addr')}</th>
                  <th>{tr('th_allow')}</th>
                  <th>{tr('eraDeviceId')}</th>
                  <th>{tr('col_status')}</th>
                </tr>
              </thead>
              <tbody>
                {(captureCfg?.listeners ?? []).map((l: any, idx: number) => (
                  <tr key={l.name || idx}>
                    <td>{l.name}</td>
                    <td>{l.device}</td>
                    <td>
                      <input
                        value={l.addr || ''}
                        readOnly={!service}
                        disabled={!service}
                        onChange={(e) => {
                          if (!service) return;
                          const listeners = [...(captureCfg.listeners || [])];
                          listeners[idx] = { ...listeners[idx], addr: e.target.value };
                          setCaptureCfg({ ...captureCfg, listeners });
                        }}
                      />
                    </td>
                    <td>
                      <input
                        value={(l.allow || []).join(', ')}
                        readOnly={!service}
                        disabled={!service}
                        onChange={(e) => {
                          if (!service) return;
                          const listeners = [...(captureCfg.listeners || [])];
                          listeners[idx] = {
                            ...listeners[idx],
                            allow: e.target.value.split(',').map((x: string) => x.trim()).filter(Boolean),
                          };
                          setCaptureCfg({ ...captureCfg, listeners });
                        }}
                      />
                    </td>
                    <td>
                      <select
                        value={l.eraDeviceId || ''}
                        onChange={(e) => {
                          const id = e.target.value;
                          void ConnectorService.BindDevice(l.name, id).then(() => refresh());
                        }}
                      >
                        <option value="">—</option>
                        {eraDevices.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="muted">{!l.localOverride && l.eraDeviceId ? tr('serverManaged') : tr('localManaged')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row">
              <Button
                type="button"
                onClick={() =>
                  void (async () => {
                    if (service) {
                      for (const l of captureCfg?.listeners || []) {
                        if (l?.name) {
                          try {
                            await ConnectorService.MarkListenerOverride(l.name);
                          } catch { /* ignore */ }
                        }
                      }
                    }
                    await ConnectorService.ApplyListeners();
                    await refresh();
                  })()
                }
              >
                {tr('applyRx')}
              </Button>
              <Button type="button" onClick={() => void ConnectorService.RestartApp()}>{tr('restartApp')}</Button>
            </div>
            <h3>{tr('eraApi')}</h3>
            <label>{tr('eraApi')}
              <input
                placeholder="https://clinic.example.local"
                value={settings.era?.apiUrl || ''}
                onChange={(e) => setSettings({ ...settings, era: { ...settings.era, apiUrl: e.target.value } })}
              />
            </label>
            <p className="muted">
              {session?.loggedIn
                ? `${session.fullName || ''} · ${session.organizationName || session.orgNo || ''}`
                : tr('notPaired')}
            </p>
            {session?.loggedIn && session?.awaitingApproval ? (
              <p className="warn">{tr('connectorPending')}{session?.connectorHostname ? ` · ${session.connectorHostname}` : ''}</p>
            ) : null}
            {session?.loggedIn && (session?.connectorStatus === 'REJECTED' || session?.connectorStatus === 'REVOKED') ? (
              <p className="warn">{tr('connectorBlocked')}: {session.connectorStatusReason || session.connectorStatus}</p>
            ) : null}
            {session?.loggedIn && session?.paired ? (
              <p className="ok">{tr('connectorActive')}</p>
            ) : null}
            <div className="row">
              <Button
                type="button"
                onClick={() =>
                  void ConnectorService.RefreshEraConfig().then(async (r) => {
                    setMsg(r?.ok ? (r.message || tr('save')) : (r?.message || r?.code || ''));
                    await refresh();
                  })
                }
              >
                {tr('checkConn')}
              </Button>
              <Button
                type="button"
                onClick={() =>
                  void ConnectorService.ImportLocalListenersToServer().then(async (r) => {
                    setMsg(r?.ok ? tr('importListeners') : (r?.message || r?.code || ''));
                    await refresh();
                  })
                }
              >
                {tr('importListeners')}
              </Button>
            </div>
            <h3>{tr('sendMode')}</h3>
            <Checkbox
              label={tr('exactMatchOnly')}
              checked={settings.era?.exactMatchOnly !== false}
              onCheckedChange={(checked) => setSettings({
                ...settings,
                era: { ...settings.era, exactMatchOnly: checked },
              })}
            />
            <table className="grid">
              <thead>
                <tr><th>{tr('th_name')}</th><th>{tr('th_server')}</th><th>{tr('th_local')}</th></tr>
              </thead>
              <tbody>
                {(captureCfg?.listeners ?? []).map((l: any) => (
                  <tr key={l.name}>
                    <td>{l.name}</td>
                    <td>{l.serverSendMode || '—'}</td>
                    <td>
                      <select
                        value={l.localSendMode || ''}
                        onChange={(e) => {
                          void ConnectorService.SetLocalSendMode(l.name, e.target.value).then(() => refresh());
                        }}
                      >
                        <option value="">{tr('sendModeFromServer')}</option>
                        <option value="AUTO_SEND">{tr('sendModeAuto')}</option>
                        <option value="TECH_REVIEW">{tr('sendModeManual')}</option>
                        <option value="CAPTURE_ONLY">{tr('sendModeCaptureOnly')}</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3>{tr('idRule')}</h3>
            <label>{tr('idDigits')}
              <input
                type="number"
                min={4}
                max={12}
                value={settings.idRule?.digits ?? 6}
                onChange={(e) => setSettings({ ...settings, idRule: { ...settings.idRule, digits: Number(e.target.value) } })}
              />
            </label>
            <Checkbox label="P / P-" checked={settings.idRule?.acceptPrefix !== false} onCheckedChange={(checked) => setSettings({ ...settings, idRule: { ...settings.idRule, acceptPrefix: checked } })} />
            <div className="row">
              <input value={idTrial.raw} onChange={(e) => setIdTrial({ ...idTrial, raw: e.target.value, canon: '', display: '', status: '' })} placeholder="p-002683" />
              <Button type="button" onClick={async () => {
                const digits = Number(settings.idRule?.digits ?? 6);
                if (digits < 4 || digits > 12) {
                  setIdTrialErr(tr('idDigitsRange'));
                  return;
                }
                setIdTrialErr('');
                const r = await ConnectorService.NormalizeIDTrial(idTrial.raw);
                setIdTrial({ ...idTrial, ...r });
                if (!r?.canon && !r?.display) setIdTrialErr(tr('reason_bad_format'));
              }}>{tr('trialBtn')}</Button>
            </div>
            <p className="muted">
              {tr('idCanon')}: {idTrial.canon || '—'} · {tr('idDisplay')}: {idTrial.display || '—'} · {tr('idStatusLabel')}: {idTrial.status || '—'}
            </p>
            {idTrialErr ? <p className="warn">{idTrialErr}</p> : null}
            <h3>{tr('paths')}</h3>
            <Button type="button" onClick={() => void ConnectorService.OpenFolder('data')}>{tr('openFolder')} data</Button>
            <Button type="button" onClick={() => void ConnectorService.OpenFolder('logs')}>{tr('openFolder')} logs</Button>
            <h3>{tr('about')}</h3>
            <p>v{version}{updateBanner?.dot ? ' · ●' : ''}</p>
            <Button
              type="button"
              onClick={() => {
                void (ConnectorService as any).CheckForUpdates?.().then(() => setMsg(tr('updateChecking')));
              }}
            >
              {tr('updateCheck')}
            </Button>
            <div className="row">
              <Button type="button" variant="primary" onClick={() => void saveSettings()}>{tr('save')}</Button>
              <Button type="button" onClick={() => void refresh()}>{tr('cancel')}</Button>
            </div>
            {msg ? <p>{msg}</p> : null}
          </section>
        )}

        {screen === 'service' && service && (
          <section className="card">
            <h3>{tr('packets')}</h3>
            <p>{packets.length} packets</p>
            <Button
              type="button"
              onClick={async () => {
                try {
                  const dir = await ConnectorService.ExportCapture();
                  setMsg(`${tr('exportDone')}: ${dir}`);
                } catch (e: any) {
                  setMsg(String(e?.message || e));
                }
              }}
            >
              {tr('export')}
            </Button>
            <QueueScreen
              tr={tr}
              items={queueItems}
              setItems={setQueueItems}
              deletePin={deletePin}
              setDeletePin={setDeletePin}
              onRefresh={() => void refresh()}
              setMsg={setMsg}
            />
            <AuditScreen
              tr={tr}
              items={auditItems}
              setItems={setAuditItems}
              filter={auditFilter}
              setFilter={setAuditFilter}
              setMsg={setMsg}
            />
            <h3>{tr('diagnostics')}</h3>
            <pre className="mono log">{logTail}</pre>
            <h3>{tr('testMap')}</h3>
            <table className="grid">
              <thead>
                <tr>
                  <th>{tr('testMapDevice')}</th>
                  <th>{tr('testMapMatch')}</th>
                  <th>{tr('testMapCode')}</th>
                  <th>{tr('testMapEra')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {testMapRules.map((r, i) => (
                  <tr key={`${r.device}-${r.code}-${i}`}>
                    <td>{r.device}</td>
                    <td>{r.match || '—'}</td>
                    <td>{r.code || '—'}</td>
                    <td>{r.era}</td>
                    <td>
                      <Button
                        type="button"
                        onClick={() =>
                          void deleteTestMapRule(r.device, r.match || '', r.code || '').then(async (res: any) => {
                            if (res?.ok) {
                              const b = await loadTestMapBundle();
                              setTestMapRules(b.rules);
                              setTestMapUnmapped(b.unmapped);
                            }
                          })
                        }
                      >
                        {tr('testMapRemove')}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row">
              <input value={testMapForm.device} onChange={(e) => setTestMapForm({ ...testMapForm, device: e.target.value })} placeholder={tr('testMapDevice')} />
              <input value={testMapForm.match} onChange={(e) => setTestMapForm({ ...testMapForm, match: e.target.value })} placeholder={tr('testMapMatch')} />
              <input value={testMapForm.code} onChange={(e) => setTestMapForm({ ...testMapForm, code: e.target.value })} placeholder={tr('testMapCode')} />
              <input value={testMapForm.era} onChange={(e) => setTestMapForm({ ...testMapForm, era: e.target.value })} placeholder={tr('testMapEra')} />
              <Button
                type="button"
                onClick={() =>
                  void ConnectorService.SaveTestMapRule(
                    testMapForm.device,
                    testMapForm.match,
                    testMapForm.code,
                    testMapForm.era,
                  ).then(async () => {
                    const b = await loadTestMapBundle();
                    setTestMapRules(b.rules);
                    setTestMapUnmapped(b.unmapped);
                  })
                }
              >
                {tr('testMapAdd')}
              </Button>
            </div>
            <h4>{tr('testMapUnmapped')}</h4>
            <ul className="muted">
              {testMapUnmapped.map((u, i) => (
                <li key={`${u.device}-${u.rawCode}-${i}`}>{u.device}: {u.rawName || u.rawCode} = {u.value}</li>
              ))}
            </ul>
            <h3>{tr('journal')}</h3>
            {diagJournal.length === 0 ? (
              <p className="muted">{tr('journalEmpty')}</p>
            ) : (
              <table className="grid">
                <thead>
                  <tr>
                    <th>{tr('journalAt')}</th>
                    <th>{tr('journalDevice')}</th>
                    <th>{tr('journalKind')}</th>
                  </tr>
                </thead>
                <tbody>
                  {diagJournal.map((row, i) => (
                    <tr key={`${row.at ?? ''}-${row.packetId ?? i}`}>
                      <td>{row.at ? fmtLocal(row.at, tz) : '—'}</td>
                      <td>{row.device || '—'}</td>
                      <td>{row.kind || row.summary || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <Button type="button" onClick={() => void ConnectorService.OpenFolder('logs')}>{tr('openFolder')}</Button>
          </section>
        )}
      </main>

      {pauseDialog ? (
        <div className="modal-backdrop" onClick={() => resolvePause(false)}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()}>
            <p>{tr('pauseConfirm')}</p>
            <div className="row">
              <Button type="button" variant="primary" onClick={() => resolvePause(true)}>{tr('pauseConfirmOk')}</Button>
              <Button type="button" onClick={() => resolvePause(false)}>{tr('cancel')}</Button>
            </div>
          </div>
        </div>
      ) : null}

      {pinForm.open ? (
        <div className="modal-backdrop" onClick={() => setPinForm({ open: false, current: '', next: '', repeat: '' })}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()}>
            <h3>{pinForm.open === 'remove' ? tr('removePin') : tr('changePin')}</h3>
            {hasPin || pinForm.open === 'remove' ? (
              <label>{tr('pinCurrent')}
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={pinForm.current}
                  onChange={(e) => setPinForm({ ...pinForm, current: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                />
              </label>
            ) : null}
            {pinForm.open === 'change' ? (
              <>
                <label>{tr('pinNew')}
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    value={pinForm.next}
                    onChange={(e) => setPinForm({ ...pinForm, next: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                  />
                </label>
                <label>{tr('pinRepeat')}
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    value={pinForm.repeat}
                    onChange={(e) => setPinForm({ ...pinForm, repeat: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                  />
                </label>
              </>
            ) : null}
            <div className="row">
              <Button
                type="button"
                variant="primary"
                onClick={async () => {
                  const res = pinForm.open === 'remove'
                    ? await ConnectorService.RemoveServicePIN(pinForm.current)
                    : await ConnectorService.ChangeServicePIN(pinForm.current, pinForm.next, pinForm.repeat);
                  if (res?.ok) {
                    setPinForm({ open: false, current: '', next: '', repeat: '' });
                    setMsg(tr('save'));
                    await refresh();
                  } else {
                    setMsg(pinMsg(res?.code));
                  }
                }}
              >
                {tr('save')}
              </Button>
              <Button type="button" onClick={() => setPinForm({ open: false, current: '', next: '', repeat: '' })}>{tr('cancel')}</Button>
            </div>
            {msg ? <p className="warn">{msg}</p> : null}
          </div>
        </div>
      ) : null}

      {codeMapModal ? (
        <div className="modal-backdrop" onClick={() => setCodeMapModal(null)}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()}>
            <h3>{tr('assignCode')}</h3>
            <label>{tr('testMapDevice')}
              <input value={codeMapModal.device} onChange={(e) => setCodeMapModal({ ...codeMapModal, device: e.target.value })} />
            </label>
            <label>{tr('testMapCode')}
              <input value={codeMapModal.deviceCode} onChange={(e) => setCodeMapModal({ ...codeMapModal, deviceCode: e.target.value })} />
            </label>
            <label>{tr('testMapEra')}
              <select
                value={codeMapForm.analyteCode}
                onChange={(e) => setCodeMapForm({ ...codeMapForm, analyteCode: e.target.value })}
              >
                <option value="">{tr('selectAnalyte')}</option>
                {codeMapForm.analyteCode
                  && !analyteCatalogOptions.includes(codeMapForm.analyteCode) ? (
                  <option value={codeMapForm.analyteCode}>{codeMapForm.analyteCode}</option>
                ) : null}
                {analyteCatalogOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            {!analyteCatalogBinding ? (
              <p className="muted">{tr('codeMapCatalogNote')}</p>
            ) : null}
            <label>{tr('serviceCode')}
              <select
                value={codeMapForm.serviceCode}
                onChange={(e) => setCodeMapForm({ ...codeMapForm, serviceCode: e.target.value })}
              >
                {serviceCatalogOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>{tr('unitFactor')}
              <input value={codeMapForm.unitFactor} onChange={(e) => setCodeMapForm({ ...codeMapForm, unitFactor: e.target.value })} placeholder="10" />
            </label>
            <div className="row">
              <Button type="button" onClick={() => setCodeMapModal(null)}>{tr('cancel')}</Button>
              <Button
                type="button"
                variant="primary"
                disabled={!codeMapModal.deviceCode || !codeMapForm.analyteCode}
                onClick={() => {
                  const factor = codeMapForm.unitFactor.trim() === '' ? null : Number(codeMapForm.unitFactor);
                  void ConnectorService.UpsertCodeMapRule(
                    codeMapModal.device,
                    codeMapModal.deviceCode,
                    codeMapForm.analyteCode,
                    codeMapForm.serviceCode || '',
                    Number.isFinite(factor as number) ? (factor as number) : null,
                  ).then(async (res: any) => {
                    if (res?.ok) {
                      await ConnectorService.RematchAfterCodeMap();
                      setMsg(res?.message ? `${tr('save')}: ${res.message}` : tr('save'));
                      setCodeMapModal(null);
                      const b = await loadTestMapBundle();
                      setTestMapRules(b.rules);
                      setTestMapUnmapped(b.unmapped);
                      void refresh();
                    } else {
                      setMsg(res?.message || res?.code || tr('reason_send_failed'));
                    }
                  }).catch((e: any) => setMsg(String(e?.message || e)));
                }}
              >
                {tr('save')}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {linkModal ? (
        <div className="modal-backdrop" onClick={() => setLinkModal(null)}>
          <div className="modal confirm" onClick={(e) => e.stopPropagation()}>
            <h3>{tr('linkOrderTitle')}</h3>
            <p className="muted">{linkModal.patientRaw}</p>
            {linkBusy ? <p>{tr('refresh')}…</p> : (
              <>
                <label>{tr('linkOrderPick')}
                  <select value={linkSelected} onChange={(e) => setLinkSelected(e.target.value)}>
                    <option value="">—</option>
                    {linkOrders.map((o) => (
                      <option key={o.id} value={o.id}>{o.patientRef?.refCode || o.id} · {o.status}</option>
                    ))}
                  </select>
                </label>
                <p className="muted">{linkLines.length} {tr('results')}</p>
                <div className="row">
                  <Button type="button" onClick={() => setLinkModal(null)}>{tr('cancel')}</Button>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!linkSelected || !linkLines.length}
                    onClick={() =>
                      void ConnectorService.EnqueueStaffResults(
                        linkSelected,
                        JSON.stringify(linkLines.map((l) => ({
                          code: l.code,
                          value: l.value,
                          unit: l.unit,
                          flag: l.flag,
                        }))),
                      ).then((res) => {
                        if (res?.ok) {
                          setMsg(tr('save'));
                          setLinkModal(null);
                          void refresh();
                        } else {
                          setMsg(res?.message || res?.code || tr('reason_send_failed'));
                        }
                      })
                    }
                  >
                    {tr('linkOrderSend')}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {workflowOrderId ? (
        <OrderWorkflowModal
          orderId={workflowOrderId}
          permissions={session?.permissions || []}
          tr={tr}
          onClose={() => setWorkflowOrderId(null)}
          onChanged={() => void refresh()}
        />
      ) : null}

      {modal ? (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal print-area" onClick={(e) => e.stopPropagation()}>
            <header>
              <h2>{modal.fullName || modal.displayCode} — {modal.panelTitle}</h2>
              <div>
                <Button type="button" onClick={() => window.print()}>{tr('print')}</Button>
                <Button type="button" onClick={() => setModal(null)}>×</Button>
              </div>
            </header>
            <h3>{tr('results')}</h3>
            <table className="grid">
              <thead>
                <tr>
                  <th>{tr('label')}</th>
                  <th>{tr('value')}</th>
                  <th>{tr('unit')}</th>
                  <th>{tr('range')}</th>
                  <th>{tr('flag')}</th>
                </tr>
              </thead>
              <tbody>
                {(modal.lines || []).map((ln: any, i: number) => (
                  <tr key={`${ln.eraCode}-${i}`} className={i > 0 && (modal.lines[i - 1]?.eraCode === ln.eraCode) ? 'dim' : ''}>
                    <td>{ln.rawName || ln.eraCode} <span className="muted">{ln.eraCode}</span>
                      {ln.reject ? <span className="tag">⚠ {tr('rejected')}</span> : null}
                      {ln.packetIncomplete ? <span className="tag">{tr('incompletePkt')}</span> : null}
                    </td>
                    <td
                      className={ln.flag && ln.flag !== 'NORMAL' ? 'bad' : ''}
                      title={
                        ln.deviceValue
                          ? `${ln.deviceValue}${ln.deviceUnits ? ` ${ln.deviceUnits}` : ''} → ${ln.value}${ln.units ? ` ${ln.units}` : ''}`
                          : undefined
                      }
                    >
                      {ln.value}
                    </td>
                    <td>{ln.units || '—'}</td>
                    <td>{ln.normText || '—'} <span className="muted">{ln.normSource}</span></td>
                    <td className={ln.flag && ln.flag !== 'NORMAL' ? 'bad' : ''}>{ln.flag || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted">
              {tr('col_received')}: {fmtLocal(modal.receivedAt, tz)} · {(modal.devices || []).join(', ')}
              {modal.hasRepeat ? ` · ${tr('repeat')}` : ''}
              {(modal.lines || []).some((ln: any) => ln.seq) ? ` · SEQ ${(modal.lines || []).map((ln: any) => ln.seq).filter(Boolean)[0]}` : ''}
              {(modal.lines || []).some((ln: any) => ln.sampleRef) ? ` · SID ${(modal.lines || []).map((ln: any) => ln.sampleRef).filter(Boolean)[0]}` : ''}
            </p>
          </div>
        </div>
      ) : null}

      <style>{`
        .pause-banner{display:flex;justify-content:space-between;align-items:center;gap:12px;background:#FEF3C7;border:1px solid #F59E0B;color:#92400E;padding:8px 12px;border-radius:8px;margin-bottom:12px;}
        .queue-attention{margin-top:0;}
        .capture-effective{margin-bottom:12px;}
        .mono-inline{font-family:ui-monospace,monospace;font-size:12px;word-break:break-all;}
        .chip.warn{background:#FEF3C7;border-color:#F59E0B;color:#92400E;}
        .update-banner{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;background:#E8F4FC;border:1px solid #2980b9;color:#1a5276;padding:8px 12px;border-radius:8px;margin-bottom:12px;}
        .update-banner-ico{font-weight:700;opacity:.7;}
        .update-banner .linkish{background:transparent;border:0;color:#2471a3;text-decoration:underline;cursor:pointer;padding:0;}
        .update-banner .icon-x{background:transparent;border:0;font-size:18px;line-height:1;cursor:pointer;color:#1a5276;}
        .device-live{margin:8px 0;padding-left:18px;}
        .device-live .warn{color:#92400E;}
        .toast.ok{background:#ECFDF5;border:1px solid #27ae60;color:#065F46;padding:8px 12px;border-radius:8px;margin-bottom:12px;}
        .modal.confirm label{display:flex;flex-direction:column;gap:4px;margin:8px 0;}
        .modal.confirm input{height:36px;border:1px solid var(--era-border);border-radius:8px;padding:0 8px;}
        .shell{display:flex;height:100%;}
        .nav{width:200px;background:#fff;border-right:1px solid var(--era-border);padding:12px;display:flex;flex-direction:column;gap:6px;}
        .nav{width:220px;align-items:stretch;padding:12px;display:flex;flex-direction:column;gap:4px;border-right:1px solid var(--era-border);background:#fff;}
        .nav .brand{font-weight:700;font-size:15px;text-align:left;}
        .nav button{width:100%;justify-content:flex-start;text-align:left;font-weight:600;border:0;background:transparent;padding:10px 12px;border-radius:8px;cursor:pointer;color:var(--era-text);border-left:3px solid transparent;}
        .nav button.active{border-left-color:var(--era-primary);background:var(--era-row-hover);}
        .nav button:hover{background:#EBEDF0;}
        .nav-bottom{margin-top:auto;display:flex;flex-direction:column;gap:6px;align-items:stretch;}
        .user-card{margin:8px 0;padding:10px;border:1px solid var(--era-border);border-radius:10px;background:var(--era-thead-bg);text-align:left;}
        .user-card-name{font-weight:700;font-size:13px;}
        .user-card-role{font-size:12px;color:var(--era-muted);}
        .fixed-cols{table-layout:fixed;width:100%;}
        .brand{font-weight:700;font-size:15px;margin-bottom:4px;}
        .badge-ro{display:inline-block;background:#e8f4fb;color:var(--era-primary);border-radius:999px;padding:2px 8px;font-size:11px;}
        .badge{background:var(--era-danger);color:#fff;border-radius:999px;padding:0 6px;margin-left:6px;font-size:11px;}
        .nav-bottom{margin-top:auto;}
        .ver{font-size:11px;color:var(--era-muted);margin-top:8px;}
        .main{flex:1;padding:16px;overflow:auto;}
        .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;}
        .top-right{display:flex;gap:8px;align-items:center;}
        .lang button{border:1px solid var(--era-border);background:#fff;padding:4px 8px;border-radius:6px;cursor:pointer;}
        .lang button.on{background:var(--era-primary);color:#fff;border-color:var(--era-primary);}
        .chip{border-radius:999px;padding:4px 10px;background:#fff;border:1px solid var(--era-border);}
        .card{background:#fff;border:1px solid var(--era-border);border-radius:var(--era-card-radius);box-shadow:var(--era-shadow);padding:12px;}
        .filters{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;align-items:end;}
        .filters input,.filters select,label input{height:36px;border:1px solid var(--era-border);border-radius:8px;padding:0 8px;}
        button{height:32px;border-radius:8px;border:1px solid var(--era-border);background:#fff;padding:0 12px;cursor:pointer;}
        button.primary{background:var(--era-primary);color:#fff;border-color:var(--era-primary);}
        .grid{width:100%;border-collapse:collapse;}
        .grid th{position:sticky;top:0;background:var(--era-thead-bg);color:var(--era-thead-text);font-size:12px;text-align:left;padding:8px;border-bottom:1px solid var(--era-border);}
        .grid td{padding:8px;border-bottom:1px solid var(--era-border);background:#fff;}
        .grid tr.patient:hover td,.grid tr.panel-row:hover td{background:var(--era-row-hover);}
        .panel-row td{background:var(--era-closed-row);}
        .panel-row:hover td{background:var(--era-closed-hover)!important;}
        .muted{color:var(--era-muted);font-size:12px;}
        .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;}
        .dot.red{background:var(--era-dot-red);} .dot.yellow{background:var(--era-dot-yellow);} .dot.green{background:var(--era-dot-green);}
        .tag{display:inline-block;margin-left:6px;background:#fee2e2;border-radius:6px;padding:0 6px;font-size:11px;}
        .pager{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--era-bg);padding-top:8px;margin-top:8px;}
        .cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;}
        .mono{font-family:ui-monospace,monospace;font-size:11px;max-height:240px;overflow:auto;background:#f8fafc;padding:8px;border-radius:8px;}
        .log{max-height:320px;}
        .warn{background:#fff7ed;border:1px solid #fed7aa;padding:8px;border-radius:8px;}
        .modal-backdrop{position:fixed;inset:0;background:rgb(0 0 0 / .35);display:flex;align-items:center;justify-content:center;z-index:50;}
        .modal{width:min(900px,94vw);max-height:90vh;overflow:auto;background:#fff;border-radius:16px;padding:16px;}
        .modal header{display:flex;justify-content:space-between;align-items:center;}
        .bad{color:var(--era-danger);font-weight:600;}
        .dim{opacity:.55;}
        .empty{color:var(--era-muted);padding:24px;}
        .chk{display:flex;gap:6px;align-items:center;height:36px;}
        .row{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;}
        .icon{width:32px;height:32px;padding:0;}
        @media print{
          body *{visibility:hidden;}
          .print-area,.print-area *{visibility:visible;}
          .print-area{position:absolute;left:0;top:0;width:100%;}
        }
      `}</style>
    </div>
    </ToastProvider>
  );
}

export default App;
