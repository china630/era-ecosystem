import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const p = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/App.tsx");
let s = fs.readFileSync(p, "utf8");

const idOld =
  "onChange={(e) => setIdTrial({ ...idTrial, raw: e.target.value, canon: '', display: '', status: '' })}";
const idNew = `onChange={(e) => {
                  const raw = e.target.value;
                  const prev = patientIdPreview(raw);
                  setIdTrial({
                    raw,
                    canon: prev?.canon || '',
                    display: prev?.display || '',
                    status: prev?.status || (prev?.ok === false ? 'bad' : ''),
                  });
                  setIdTrialErr('');
                }}`;
if (s.includes(idOld)) s = s.replace(idOld, idNew);

if (!s.includes("EraLinkStatusJSON")) {
  s = s.replace(
    "void ConnectorService.GetStatusSummary().then((sum) => setSummary(sum ?? {}));",
    `void ConnectorService.GetStatusSummary().then((sum) => setSummary(sum ?? {}));
      void (ConnectorService as any).EraLinkStatusJSON?.().then((raw: any) => {
        try { setEraLink(parseBinding(raw) || {}); } catch { /* ignore */ }
      }).catch(() => undefined);
      void (ConnectorService as any).QueueSummary?.().then((q: any) => {
        setQueuePending(Number(q?.pending ?? q?.Pending ?? 0));
        setQueueHasError(Number(q?.failed ?? q?.held ?? 0) > 0);
      }).catch(() => undefined);`,
  );
}

if (!s.includes("e.key === 'F5'")) {
  s = s.replace(
    "if (e.key === 'Escape') {",
    `if (e.key === 'F5') { e.preventDefault(); void refresh(); setBoardRefreshKey((k) => k + 1); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        const el = document.querySelector('.desk-toolbar .search') as HTMLInputElement | null;
        el?.focus();
        return;
      }
      if (e.key === 'Escape') {`,
  );
}

const start = s.indexOf("  return (\n    <ToastProvider copyLabel={tr('btn.copy')}>\n    <div className=\"shell\">");
const mainStart = s.indexOf("      <main className=\"main\">", start);
const patientBoard = s.indexOf("{screen === 'patients' && (", start);
if (start < 0 || mainStart < 0 || patientBoard < 0) {
  console.error("anchors missing", { start, mainStart, patientBoard });
  process.exit(1);
}

const shellHead = `  return (
    <ToastProvider copyLabel={tr('btn.copy')}>
    <div className="desk-shell" lang={lang}>
      <MenuBar
        tr={tr}
        onAction={(id) => {
          if (id === 'file.quit') { setQuitDialog(true); return; }
          if (id === 'view.refresh') { void refresh(); setBoardRefreshKey((k) => k + 1); return; }
          if (id === 'view.tab.board') { setScreen('patients'); return; }
          if (id === 'view.tab.unmatched') { setScreen('unmatched'); return; }
          if (id === 'view.tab.incoming') { setScreen('incoming'); return; }
          if (id === 'tools.techMode') {
            void (async () => {
              if (!hasPin) { setPinForm({ open: 'change', current: '', next: '', repeat: '' }); setDialog('pin'); return; }
              const first = await ConnectorService.ServiceUnlock('');
              if (first?.ok) { setService(true); setScreen('service'); return; }
              const pin = window.prompt(tr('pinPrompt')) || '';
              const res = await ConnectorService.ServiceUnlock(pin);
              if (res?.ok) { setService(true); setScreen('service'); }
              else setMsg(pinMsg(res?.code));
            })();
            return;
          }
          if (id === 'tools.queue') { setDialog('queue'); return; }
          if (id === 'tools.audit') { setDialog('audit'); return; }
          if (id === 'tools.eventLog') { setDialog('eventLog'); return; }
          if (id === 'tools.packets') { setDialog('packets'); return; }
          if (id.startsWith('settings.') || id.startsWith('devices.') || id.startsWith('help.')) {
            setDialog(id);
            if (id === 'settings.general' || id === 'settings.era' || id === 'settings.idRule' || id === 'settings.listeners' || id === 'devices.listeners') {
              setScreen('settings');
            }
            return;
          }
          if (id === 'file.export') { void ConnectorService.ExportDiagnosticsBundle?.(); return; }
          if (id === 'file.openData' || id === 'file.openLogs') { void (ConnectorService as any).OpenDataFolder?.(); return; }
        }}
      />
      <Toolbar
        tr={tr}
        lang={lang}
        search={boardSearch}
        setSearch={setBoardSearch}
        dateYmd={boardDate}
        setDateYmd={setBoardDate}
        onRefresh={() => { void refresh(); setBoardRefreshKey((k) => k + 1); }}
      />
      <div className="desk-tabs" role="tablist">
        <button type="button" role="tab" className={\`desk-tab\${screen === 'patients' ? ' active' : ''}\`} onClick={() => setScreen('patients')}>
          {tr('tab.board' as MsgKey)}
        </button>
        <button type="button" role="tab" className={\`desk-tab\${screen === 'unmatched' ? ' active' : ''}\`} onClick={() => setScreen('unmatched')}>
          {tr('tab.unmatched' as MsgKey)}{attentionN ? \` (\${attentionN})\` : ''}
        </button>
        <button type="button" role="tab" className={\`desk-tab\${screen === 'incoming' ? ' active' : ''}\`} onClick={() => setScreen('incoming')}>
          {tr('tab.incoming' as MsgKey)}
        </button>
      </div>
      {eraLink.state === 'serverError' && queuePending > 0 ? (
        <div className="critical-banner" role="alert">{tr('criticalEraQueue' as MsgKey)}</div>
      ) : null}
      <main className="desk-main">
        <UpdateConfirmModal
          tr={tr}
          version={updateBanner.version || ''}
          open={updateModal}
          onClose={() => setUpdateModal(false)}
          onApplied={() => { setUpdateModal(false); setUpdateToast(tr('updateApplying')); }}
        />
        {updateToast ? <p className="toast ok">{updateToast}</p> : null}
`;

// Find from start through just before patient board, replace with shellHead
const beforePatients = s.slice(0, patientBoard);
const afterMarker = beforePatients.lastIndexOf("<main className=\"main\">");
if (afterMarker < 0) {
  console.error("main not found");
  process.exit(1);
}
// Keep everything before the old return shell
const prefix = s.slice(0, start);
const restFromPatients = s.slice(patientBoard);

// Inject IncomingScreen after unmatched block later via another replace
s = prefix + shellHead + restFromPatients;

// Close desk-main and add StatusBar before style block: replace closing of main/shell
if (!s.includes("<StatusBar")) {
  s = s.replace(
    "      <style>{`",
    `      </main>
      <StatusBar
        tr={tr}
        receiveState={summary.paused ? 'paused' : summary.state === 'stopped' ? 'offline' : 'active'}
        devices={(devices || []).map((d: any) => ({
          name: d.name || d.device || '?',
          ok: d.lastError ? 'error' : (d.lastPacketAt || d.LastPacketAt) ? 'ok' : 'stale',
          lastAt: d.lastPacketAt || d.LastPacketAt,
        }))}
        eraState={(eraLink.state as any) || (session?.paired ? 'connected' : session?.awaitingApproval ? 'pending' : 'offline')}
        eraHint={eraLink.lastError || undefined}
        queueN={queuePending}
        queueError={queueHasError}
        attentionN={attentionN}
        techMode={!!service}
        userName={session?.fullName || undefined}
        version={version}
        updateDot={!!updateBanner?.visible}
        onClickZone={(z) => {
          if (z === 'attention') setScreen('unmatched');
          if (z === 'queue') setDialog('queue');
          if (z === 'era') setDialog('settings.era');
          if (z === 'version') setDialog('help.about');
        }}
      />
      <DialogFrame tr={tr} title={tr('dlg.general.title' as MsgKey)} open={dialog === 'settings.general'} onCancel={() => setDialog(null)} onOk={() => setDialog(null)}>
        <label>{tr('language' as MsgKey) || 'Language'}
          <select value={lang} onChange={async (e) => {
            const l = e.target.value as Lang;
            setLang(l);
            await ConnectorService.SetLanguage(l);
            if (settings) {
              const next = { ...settings, language: l };
              setSettings(next);
              await ConnectorService.SaveSettings(next, captureCfg ?? { listeners: [] });
            }
          }}>
            <option value="az">AZ</option>
            <option value="ru">RU</option>
            <option value="en">EN</option>
          </select>
        </label>
      </DialogFrame>
      <style>{\``,
  );
}

// Insert Incoming tab content after unmatched block
if (!s.includes("screen === 'incoming'")) {
  s = s.replace(
    "{screen === 'unmatched' && (",
    `{screen === 'incoming' && (
          <IncomingScreen
            tr={tr}
            tz={tz}
            fmtLocal={fmtLocal}
            rows={(unmatched || []).map((u: any) => ({
              id: u.id || u.packetId,
              device: u.device,
              deviceName: u.deviceName || u.device,
              patientRaw: u.patientRaw || u.pidRaw,
              pidCurrent: u.pidCurrent,
              status: u.status || u.reason,
              receivedAt: u.receivedAt || u.at,
              preview: u.preview || u.valuesPreview,
              valuesPreview: u.valuesPreview || u.preview,
              rawFrame: u.rawFrame || u.raw,
              pipeline: { received: u.receivedAt, parsed: u.receivedAt, buffer: u.sentAt, order: u.orderAt },
            }))}
            onRefresh={() => void refresh()}
          />
        )}

        {screen === 'unmatched' && (`,
  );
}

// Fix PatientBoard props if still old
if (s.includes("<PatientBoardScreen") && !s.includes("dateYmd={boardDate}")) {
  s = s.replace(
    /<PatientBoardScreen\s+[\s\S]*?\/>/,
    `<PatientBoardScreen
            tr={tr}
            lang={lang}
            isLoggedIn={isLoggedIn}
            paired={!!session?.paired}
            awaitingApproval={!!session?.awaitingApproval}
            tz={tz}
            fmtLocal={fmtLocal}
            todayYmd={todayYmd(tz)}
            dateYmd={boardDate}
            searchQ={boardSearch}
            refreshKey={boardRefreshKey}
          />`,
  );
}

fs.writeFileSync(p, s);
console.log("App.tsx desktop shell patched");
