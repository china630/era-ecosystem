import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConnectorService } from '../../bindings/era/lab-connector/internal/app';
import type { Lang, MsgKey } from '../i18n';
import type { CsvTable } from '../lib/exportVisibleCsv';
import { humanDeviceLabel } from '../lib/deviceLabels';
import { parseBinding } from '../lib/parseBinding';
import { Button } from '../ui/Button';
import { BoardPanelDetail } from './BoardPanelDetail';
import type { BoardPanel } from '../lib/boardPanels';
import { addShiftWorkRef, readShiftWorkRefs } from '../lib/boardShiftWork';

type Props = {
  tr: (k: MsgKey) => string;
  lang?: Lang;
  isLoggedIn: boolean;
  paired: boolean;
  awaitingApproval: boolean;
  tz: string;
  fmtLocal: (iso: string, tz: string) => string;
  todayYmd: string;
  /** Controlled calendar day (YYYY-MM-DD); when set, internal date state follows it. */
  dateYmd?: string;
  searchQ?: string;
  /** Bump to force list refresh from parent toolbar. */
  refreshKey?: number;
  onRefresh?: () => void;
  onCsvProvider?: (fn: (() => CsvTable | null) | null) => void;
  onOpenUnmatched?: () => void;
};

type BoardListRow = {
  patientRefId?: string;
  refCode?: string;
  fullName?: string;
  testCount?: number;
  deviceNames?: string[];
  lastReceivedAt?: string | null;
};

type BoardPayload = {
  patient?: { refCode?: string; fullName?: string };
  panels?: BoardPanel[];
  unordered?: BoardPanel[];
  error?: string;
};

function displayId(refCode: string): string {
  return refCode.replace(/^P-/i, '').replace(/^P/i, '');
}

function listDeviceNames(
  names: string[] | undefined,
  tr: (k: MsgKey) => string,
): { text: string; stale?: boolean } {
  if (names === undefined) return { text: '—', stale: true };
  if (!names.length) return { text: tr('unknownDevice') };
  const text = names
    .map((n) => {
      const raw = String(n || '').trim();
      if (!raw) return tr('unknownDevice');
      const human = humanDeviceLabel(raw);
      return human === '—' ? tr('unknownDevice') : human;
    })
    .join(', ');
  return { text };
}

export function PatientBoardScreen({
  tr,
  lang = 'az',
  isLoggedIn,
  paired,
  awaitingApproval,
  tz,
  fmtLocal,
  todayYmd,
  dateYmd: dateYmdProp,
  searchQ,
  refreshKey,
  onRefresh,
  onCsvProvider,
  onOpenUnmatched,
}: Props) {
  const [internalDateYmd, setInternalDateYmd] = useState(todayYmd);
  const dateYmd = dateYmdProp ?? internalDateYmd;
  const [list, setList] = useState<BoardListRow[]>([]);
  const [shiftTick, setShiftTick] = useState(0);
  const [listMsg, setListMsg] = useState('');
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [board, setBoard] = useState<BoardPayload | null>(null);
  const [detailMsg, setDetailMsg] = useState('');
  const [splitPct, setSplitPct] = useState(48);
  const splitDrag = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!splitDrag.current) return;
      const host = document.querySelector('.patient-board-split') as HTMLElement | null;
      if (!host) return;
      const rect = host.getBoundingClientRect();
      const pct = Math.min(72, Math.max(28, ((e.clientX - rect.left) / rect.width) * 100));
      setSplitPct(pct);
    };
    const onUp = () => {
      splitDrag.current = false;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const dateInputLang = useMemo(() => {
    if (lang === 'az') return 'az';
    if (lang === 'ru') return 'ru';
    return 'en';
  }, [lang]);

  const mergedList = useMemo(() => {
    const byRef = new Map<string, BoardListRow>();
    for (const row of list) {
      if (row.refCode) byRef.set(row.refCode, row);
    }
    for (const refCode of readShiftWorkRefs()) {
      if (!byRef.has(refCode)) {
        byRef.set(refCode, {
          refCode,
          fullName: tr('board.shiftWorkStub' as MsgKey),
          testCount: 0,
          deviceNames: [],
          lastReceivedAt: null,
        });
      }
    }
    return [...byRef.values()];
  }, [list, shiftTick, tr]);

  const filteredList = useMemo(() => {
    const needle = searchQ?.trim().toLowerCase();
    if (!needle) return mergedList;
    return mergedList.filter((row) => {
      const name = (row.fullName || '').toLowerCase();
      const id = row.refCode ? displayId(row.refCode).toLowerCase() : '';
      return name.includes(needle) || id.includes(needle);
    });
  }, [mergedList, searchQ]);

  const selectedIndex = useMemo(() => {
    if (!selectedRef) return -1;
    return filteredList.findIndex((r) => r.refCode === selectedRef);
  }, [filteredList, selectedRef]);

  useEffect(() => {
    if (!selectedRef) return;
    if (!filteredList.some((r) => r.refCode === selectedRef)) {
      setSelectedRef(null);
      setBoard(null);
      setDetailMsg('');
    }
  }, [filteredList, selectedRef]);

  useEffect(() => {
    if (!onCsvProvider) return;
    onCsvProvider(() => {
      if (!filteredList.length) return null;
      return {
        filename: `lis-board-${dateYmd}.csv`,
        headers: [tr('col_id'), tr('col_patient'), tr('col_testCount'), tr('col_devices'), tr('col_received')],
        rows: filteredList.map((row) => {
          const devices = listDeviceNames(row.deviceNames, tr);
          return [
            row.refCode ? displayId(row.refCode) : '',
            row.fullName || '',
            String(row.testCount ?? ''),
            devices.text === '—' ? '' : devices.text,
            row.lastReceivedAt ? fmtLocal(row.lastReceivedAt, tz) : '',
          ];
        }),
      };
    });
    return () => onCsvProvider(null);
  }, [onCsvProvider, filteredList, dateYmd, tr, fmtLocal, tz]);

  const loadList = useCallback(async () => {
    if (!isLoggedIn) return;
    setListMsg('');
    try {
      const listFn = ConnectorService.PatientsBoardJSON as typeof ConnectorService.PatientsBoardJSON & {
        (d: string, open?: boolean): ReturnType<typeof ConnectorService.PatientsBoardJSON>;
      };
      const raw = await listFn(dateYmd, true);
      const parsed = parseBinding<{ items?: BoardListRow[]; error?: string }>(raw);
      if (parsed.error) {
        setListMsg(parsed.error);
        setList([]);
        return;
      }
      const items = parsed.items || [];
      setList(items);
      setShiftTick((t) => t + 1);
      onRefreshRef.current?.();
    } catch (e: any) {
      setListMsg(e?.message || tr('loadFail'));
      setList([]);
    }
  }, [dateYmd, isLoggedIn, tr]);

  const loadDetail = useCallback(
    async (patientRef: string) => {
      const q = patientRef.trim();
      if (!q) return;
      setDetailMsg('');
      try {
        const raw = await ConnectorService.PatientBoardJSON(q);
        const parsed = parseBinding<BoardPayload>(raw);
        if (parsed.error) {
          setDetailMsg(parsed.error);
          setBoard(null);
          return;
        }
        setBoard(parsed);
      } catch (e: any) {
        setDetailMsg(e?.message || tr('loadFail'));
        setBoard(null);
      }
    },
    [tr],
  );

  const selectPatient = useCallback(
    (row: BoardListRow) => {
      if (!row.refCode) return;
      addShiftWorkRef(row.refCode);
      setShiftTick((t) => t + 1);
      const id = displayId(row.refCode);
      setSelectedRef(row.refCode);
      void loadDetail(id);
    },
    [loadDetail],
  );

  const selectByIndex = useCallback(
    (index: number) => {
      const row = filteredList[index];
      if (row) selectPatient(row);
    },
    [filteredList, selectPatient],
  );

  useEffect(() => {
    if (!isLoggedIn) {
      setBoard(null);
      setDetailMsg('');
      setSelectedRef(null);
      setList([]);
      return;
    }
    setBoard(null);
    setDetailMsg('');
    setSelectedRef(null);
    setList([]);
    void loadList();
  }, [isLoggedIn, paired, awaitingApproval, dateYmd]);

  useEffect(() => {
    if (dateYmdProp == null) setInternalDateYmd(todayYmd);
  }, [todayYmd, dateYmdProp]);

  useEffect(() => {
    if (!isLoggedIn) return;
    void loadList();
  }, [refreshKey, isLoggedIn, loadList]);

  useEffect(() => {
    if (!isLoggedIn) return;
    const tick = window.setInterval(() => void loadList(), 30_000);
    const onFocus = () => void loadList();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener('focus', onFocus);
    };
  }, [isLoggedIn, loadList]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const target = e.target as HTMLElement | null;
      if (target && /^(input|textarea|select)$/i.test(target.tagName)) return;
      if (!filteredList.length) return;
      e.preventDefault();
      let next = selectedIndex;
      if (e.key === 'ArrowDown') next = selectedIndex < 0 ? 0 : Math.min(selectedIndex + 1, filteredList.length - 1);
      else next = selectedIndex < 0 ? filteredList.length - 1 : Math.max(selectedIndex - 1, 0);
      if (next !== selectedIndex) selectByIndex(next);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filteredList.length, selectedIndex, selectByIndex]);

  const listEmptyMessage = useMemo(() => {
    if (listMsg) return null;
    const q = searchQ?.trim();
    if (mergedList.length === 0) return tr('emptyBoardDay');
    if (q && filteredList.length === 0) return tr('searchNoMatch');
    return null;
  }, [mergedList.length, filteredList.length, searchQ, listMsg, tr]);

  if (!isLoggedIn) {
    return <p className="muted">{tr('reason_waiting_session')}</p>;
  }

  return (
    <div className="patient-board" lang={dateInputLang}>
      {!paired && awaitingApproval ? (
        <p className="warn">{tr('connectorPending')}</p>
      ) : null}
      {!paired && !awaitingApproval ? (
        <p className="muted">{tr('notPaired')}</p>
      ) : null}

      {dateYmdProp == null ? (
        <div className="filters-row">
          <label>
            {tr('dateFrom')}
            <input
              type="date"
              lang={dateInputLang}
              value={dateYmd}
              onChange={(e) => setInternalDateYmd(e.target.value)}
            />
          </label>
          <Button type="button" onClick={() => void loadList()} title={tr('refresh')} aria-label={tr('refresh')}>
            ⟳
          </Button>
        </div>
      ) : null}

      {list.length > 0 && list.some((r) => r.testCount === undefined && r.deviceNames === undefined) ? (
        <p className="warn" role="status">{tr('boardApiStale' as MsgKey)}</p>
      ) : null}

      {listMsg ? <p className="warn">{listMsg}</p> : null}

      <div className="patient-board-split" style={{ ['--board-split-w' as string]: `${splitPct}%` }}>
        <div className="patient-board-split__pane-left">
          {filteredList.length === 0 && listEmptyMessage ? (
            <p className="muted">{listEmptyMessage}</p>
          ) : (
            <table className="data-table fixed-cols board-list-table">
              <thead>
                <tr>
                  <th>{tr('col_patient')}</th>
                  <th>{tr('patientId')}</th>
                  <th title={tr('uniqueTests')}>{tr('col_testCount')}</th>
                  <th>{tr('col_devices')}</th>
                  <th>{tr('col_lastTime')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredList.map((row) => {
                  const id = row.refCode ? displayId(row.refCode) : '—';
                  const key = row.patientRefId || row.refCode || id;
                  const active = row.refCode != null && selectedRef === row.refCode;
                  return (
                    <tr
                      key={key}
                      className={`patient row-selectable${active ? ' row-active' : ''}`}
                      onClick={() => selectPatient(row)}
                    >
                      <td title={row.fullName || ''}>{row.fullName || '—'}</td>
                      <td>{id}</td>
                      <td>{row.testCount === undefined ? '—' : row.testCount}</td>
                      <td
                        title={
                          listDeviceNames(row.deviceNames, tr).stale
                            ? tr('board.deviceNamesStale' as MsgKey)
                            : listDeviceNames(row.deviceNames, tr).text
                        }
                      >
                        {listDeviceNames(row.deviceNames, tr).text}
                      </td>
                      <td>{row.lastReceivedAt ? fmtLocal(row.lastReceivedAt, tz) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div
          className="patient-board-split__divider"
          role="separator"
          aria-orientation="vertical"
          title="—"
          onMouseDown={() => {
            splitDrag.current = true;
          }}
        />

        <div className="patient-board-split__pane-right">
          {!selectedRef ? (
            <p className="muted" style={{ marginTop: 8 }}>
              {tr('boardSelectPatient' as MsgKey)}
            </p>
          ) : null}
          {detailMsg ? <p className="warn">{detailMsg}</p> : null}
          {selectedRef && board && !detailMsg ? (
            <BoardPanelDetail
              tr={tr}
              lang={lang}
              tz={tz}
              fmtLocal={fmtLocal}
              patientRef={selectedRef}
              board={board}
              onSent={() => void loadDetail(displayId(selectedRef))}
              onOpenUnmatched={onOpenUnmatched}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}