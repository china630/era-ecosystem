'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  DatePicker,
  FilterChips,
  EraListFilterBar,
  EraListWorkspace,
  Field,
  FORM_FIELD_GROUP_CLASS,
  LIST_PAGE_SHELL_CLASS,
  ListPaginationFooter,
  MODAL_FIELD_LABEL_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
  usePaginatedList,
} from '@era/satellite-kit/ui';
import { HotelDataGrid } from '@/components/HotelDataGrid';
import { HkStatusMark } from '@/components/HkStatusMark';
import { Cake, Car, MessageSquare, Plus, Shirt } from 'lucide-react';
import { bakuDateDisplay, todayBakuYmd } from '@era/satellite-kit/time';
import { birthdayIconVisible, birthdayNightInStay } from '@/lib/stay-birthday';
import ReservationCardModal from '@/components/ReservationCardModal';
import { ReservationNoteLine } from '@/components/reservation-card/ReservationNoteLine';
import { useAuth } from '@/hooks/useAuth';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { useListPaginationLabels } from '@/hooks/useListPaginationLabels';
import {
  bookingSourceKind,
  inferSourceKindFromAgency,
} from '@/lib/booking-source-kind';
import {
  RESERVATION_QUEUE_CODES,
  isReservationQueue,
  queueIgnoresDates,
  type ReservationQueue,
} from '@/lib/reservation-queue';

type GuestSegment = {
  name: string;
  departed: boolean;
  birthDate?: string | null;
  reservationGuestId?: string | null;
  guestId?: string | null;
};

type Row = {
  id: string;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  /** Open business day at CI — shown in Giriş when set. */
  checkInBusinessDate?: string | null;
  /** Open business day at CO — shown in Çıxış when set. */
  checkOutBusinessDate?: string | null;
  guest: { id?: string | null; fullName: string; birthDate?: string | null };
  guestLabel?: string;
  guestSegments?: GuestSegment[];
  noteText?: string | null;
  room: { roomNumber: string; status: string; hkCondition?: string | null } | null;
  roomType: { code: string };
  agency: { code: string; name?: string | null } | null;
  company?: { code: string; name?: string | null } | null;
  source?: { code: string; name?: string | null } | null;
  walkInProfileCode?: string | null;
  adults: number;
  children?: number;
  children11_6?: number;
  children5_2?: number;
  children1_0?: number;
  hasNotes?: boolean;
  notePreview?: string | null;
  notes?: Array<{ noteType: string; text: string }>;
  transfers?: Array<{ direction: 'IN' | 'OUT'; pickupOn: string }>;
  guestTransfers?: Array<{
    reservationGuestId?: string | null;
    guestId?: string | null;
    direction: 'IN' | 'OUT';
    pickupOn: string;
  }>;
  laundryOpen?: boolean;
};

type NumberedRow = Row & { rowNo: number };

const ROW_BG: Record<string, string> = {
  IN_HOUSE: 'bg-amber-50',
  CONFIRMED: 'bg-white',
  OPTION: 'bg-slate-50',
  CHECKED_OUT: 'bg-[#EBEDF0]',
  CANCELLED: 'bg-rose-50/50',
  NO_SHOW: 'bg-rose-50',
};

/** Sell path + company when both are set (corp walk-in / agency+company, etc.). */
function partyChannelLabel(row: Row, t: (key: string) => string): string {
  const kind = row.source?.code
    ? bookingSourceKind(row.source.code)
    : inferSourceKindFromAgency(row.agency?.code, row.agency?.name);
  const company = (row.company?.name || row.company?.code || '').trim();
  const agency = (row.agency?.name || row.agency?.code || '').trim();
  const parts: string[] = [];
  if (kind === 'WALKIN') {
    const profile = row.walkInProfileCode?.trim();
    parts.push(profile ? `${t('sourceWalkIn')} · ${profile}` : t('sourceWalkIn'));
  } else if (kind === 'AGENCY') {
    parts.push(agency || t('sourceAgency'));
  } else if (kind === 'BOOKING') {
    parts.push(agency || row.source?.name || t('sourceOta'));
  } else if (kind === 'CORPORATE') {
    // Company is the bill-to; still show travel agent when both are on the stay.
    if (agency) parts.push(agency);
  } else if (kind === 'WEB') {
    parts.push(row.source?.name || t('sourceWeb'));
  } else if (agency) {
    parts.push(agency);
  } else if (row.source?.name) {
    parts.push(row.source.name);
  }
  if (company && !parts.includes(company)) parts.push(company);
  if (parts.length === 0 && kind === 'CORPORATE') parts.push(t('sourceCorporate'));
  return parts.length > 0 ? parts.join(' · ') : '—';
}

function childrenCount(row: Row): number {
  if (typeof row.children === 'number') return row.children;
  return (row.children11_6 ?? 0) + (row.children5_2 ?? 0) + (row.children1_0 ?? 0);
}

/** FO list dates: business stamp when realized, else planned stay dates. */
function foListArrivalYmd(row: Row): string {
  return String(row.checkInBusinessDate ?? row.checkInDate).slice(0, 10);
}

function foListDepartureYmd(row: Row): string {
  return String(row.checkOutBusinessDate ?? row.checkOutDate).slice(0, 10);
}

type ListFilters = {
  q: string;
  queue: ReservationQueue;
  overdue: boolean;
  noteQ: string;
  notesOnly: boolean;
  guestId: string;
  dateFrom: string;
  dateTo: string;
  sort: string;
  dir: 'asc' | 'desc' | '';
};

export default function ReservationsListPage() {
  const { can } = useAuth();
  const t = useTranslations('reservationList');
  const tCard = useTranslations('reservationCard');
  const tRes = useTranslations('reservationStatus');
  const tc = useTranslations('common');
  const paginationLabels = useListPaginationLabels();
  const searchParams = useSearchParams();
  const guestIdFilter = searchParams.get('guestId') ?? '';

  const [cardId, setCardId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState('room');
  const [sortDir, setSortDir] = useState<'asc' | 'desc' | ''>('asc');
  const [createOpen, setCreateOpen] = useState(false);
  const [q, setQ] = useState('');
  const [queue, setQueue] = useState<ReservationQueue>(() => {
    const fromUrl = searchParams.get('queue');
    if (isReservationQueue(fromUrl)) return fromUrl;
    return searchParams.get('guestId') ? 'all' : 'bookings';
  });
  const [overdue, setOverdue] = useState(searchParams.get('overdue') === '1');
  const [noteQ, setNoteQ] = useState(searchParams.get('noteQ') ?? '');
  const [notesOnly, setNotesOnly] = useState(searchParams.get('hasNotes') === '1');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    if (guestIdFilter) setQueue('all');
  }, [guestIdFilter]);

  useEffect(() => {
    setNotesOnly(searchParams.get('hasNotes') === '1');
  }, [searchParams]);

  const filters = useMemo<ListFilters>(
    () => ({
      q,
      queue,
      overdue: queue === 'bookings' && overdue,
      noteQ,
      notesOnly,
      guestId: guestIdFilter,
      dateFrom,
      dateTo,
      sort: sortKey,
      dir: sortDir,
    }),
    [q, queue, overdue, noteQ, notesOnly, guestIdFilter, dateFrom, dateTo, sortKey, sortDir],
  );

  const fetcher = useCallback(
    async ({
      page,
      pageSize,
      filters: f,
    }: {
      page: number;
      pageSize: number;
      filters: ListFilters;
    }) => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        queue: f.queue,
      });
      if (f.overdue) params.set('overdue', '1');
      if (f.guestId) params.set('guestId', f.guestId);
      if (f.q.trim()) params.set('q', f.q.trim());
      if (f.noteQ.trim()) params.set('noteQ', f.noteQ.trim());
      if (f.notesOnly) params.set('hasNotes', '1');
      if (f.dateFrom) params.set('dateFrom', f.dateFrom);
      if (f.dateTo) params.set('dateTo', f.dateTo);
      if (f.sort && f.dir) {
        params.set('sort', f.sort);
        params.set('dir', f.dir);
      }
      const res = await fetch(`/api/reports/reservations-grid?${params}`);
      const data = await res.json();
      if (!res.ok) {
        showApiError(data, tc('loadError'));
        throw new Error(typeof data?.error === 'string' ? data.error : tc('loadError'));
      }
      return data;
    },
    [tc],
  );

  const {
    items: rows,
    total,
    page,
    pageSize,
    setPage,
    setPageSize,
    loading,
    reload,
  } = usePaginatedList<Row, ListFilters>({ fetcher, filters, defaultPageSize: 100 });

  const numberedRows = useMemo(
    () =>
      rows.map((row, index) => ({
        ...row,
        rowNo: (page - 1) * pageSize + index + 1,
      })),
    [rows, page, pageSize],
  );

  async function copyResId(id: string) {
    const short = id.slice(0, 8);
    try {
      await navigator.clipboard.writeText(short);
      showSuccess(t('resIdCopied'));
    } catch {
      showApiError({ error: t('resIdCopyFailed') }, tc('error'));
    }
  }

  if (!can(PERMISSIONS.RESERVATIONS_READ)) {
    return <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{tc('accessDenied')}</p>;
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <div className="mb-4 shrink-0">
        <PageHeader
          title={t('title')}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {can(PERMISSIONS.RESERVATIONS_WRITE) ? (
                <button
                  type="button"
                  className={PRIMARY_BUTTON_CLASS}
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  {t('add')}
                </button>
              ) : null}
            </div>
          }
        />
      </div>
      <div className="mb-3 shrink-0">
        <FilterChips
          value={queue}
          onChange={(code) => {
            setQueue(code as typeof queue);
            setOverdue(false);
          }}
          items={RESERVATION_QUEUE_CODES.map((code) => ({
            id: code,
            label: t(`queue.${code}`),
          }))}
        />
      </div>
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={tc('filterReset')}
            onReset={() => {
              setQ('');
              setQueue(guestIdFilter ? 'all' : 'bookings');
              setOverdue(false);
              setNoteQ('');
              setNotesOnly(false);
              setDateFrom('');
              setDateTo('');
            }}
            actionsExtra={
              <div className={FORM_FIELD_GROUP_CLASS}>
                <span className={MODAL_FIELD_LABEL_CLASS} aria-hidden>
                  {'\u00a0'}
                </span>
                <button
                  type="button"
                  className={notesOnly ? PRIMARY_BUTTON_CLASS : SECONDARY_BUTTON_CLASS}
                  onClick={() => setNotesOnly((v) => !v)}
                >
                  {t('filterNotes')}
                </button>
              </div>
            }
          >
            <Field
              label={tc('search')}
              preset="longText"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {queueIgnoresDates(queue) ? null : (
              <>
                <DatePicker
                  label={tc('from')}
                  value={dateFrom}
                  onChange={setDateFrom}
                  placeholder={tc('datePlaceholder')}
                  openCalendarLabel={tc('openCalendar')}
                />
                <DatePicker
                  label={tc('to')}
                  value={dateTo}
                  onChange={setDateTo}
                  placeholder={tc('datePlaceholder')}
                  openCalendarLabel={tc('openCalendar')}
                />
              </>
            )}
            <Field
              label={t('notes')}
              preset="longText"
              value={noteQ}
              onChange={(e) => setNoteQ(e.target.value)}
            />
          </EraListFilterBar>
        }
        toolbar={(() => {
          const selected = numberedRows.find((row) => row.id === selectedId);
          const selectedNotes = (selected?.notes ?? []).filter((note) => (note.text ?? '').trim());
          return (
            <div className="mb-1 h-8 shrink-0 overflow-hidden">
              {selectedNotes.length > 0 ? (
                <ReservationNoteLine
                  className="m-0 h-8 overflow-hidden rounded-md border border-[#D5DADF] bg-[#F8F9FA] px-2.5 py-1.5 text-[12px] leading-5 text-[#34495E]"
                  notes={selectedNotes}
                />
              ) : (
                <div className="h-8 rounded-md border border-transparent" aria-hidden />
              )}
            </div>
          );
        })()}
        table={
          <div className="flex min-h-0 flex-1 flex-col">
            <HotelDataGrid<NumberedRow & Record<string, unknown>>
              columns={[
                {
                  key: 'rowNo',
                  header: t('rowNo'),
                  sortable: false,
                  className: `w-12 whitespace-nowrap tabular-nums ${TEXT_MUTED_CLASS}`,
                  render: (r) => String(r.rowNo),
                },
                {
                  key: 'room',
                  header: t('room'),
                  sortable: true,
                  render: (r) => r.room?.roomNumber ?? '—',
                },
                {
                  key: 'hk',
                  header: t('hk'),
                  sortable: true,
                  render: (r) =>
                    r.room ? <HkStatusMark status={r.room.hkCondition ?? r.room.status} /> : '—',
                },
                {
                  key: 'agency',
                  header: t('partyChannel'),
                  sortable: true,
                  sortValue: (r) => partyChannelLabel(r, tCard),
                  render: (r) => partyChannelLabel(r, tCard),
                },
                {
                  key: 'guest',
                  header: t('guest'),
                  sortable: true,
                  render: (r) => {
                    const segments =
                      r.guestSegments && r.guestSegments.length > 0
                        ? r.guestSegments
                        : [{
                            name: r.guestLabel || r.guest.fullName,
                            departed: false,
                            birthDate: r.guest.birthDate ?? null,
                            reservationGuestId: null,
                            guestId: r.guest.id ?? null,
                          }];
                    return (
                      <span className="inline-flex flex-wrap items-center gap-1">
                        {segments.map((seg, index) => (
                          <span key={`${seg.name}-${index}`} className="inline-flex items-center">
                            {index > 0 ? (
                              <span className={`${TEXT_MUTED_CLASS} mx-0.5`}>/</span>
                            ) : null}
                            {(() => {
                              const guestTransferTitle = (r.guestTransfers ?? [])
                                .filter(
                                  (row) =>
                                    (seg.reservationGuestId && row.reservationGuestId === seg.reservationGuestId) ||
                                    (!seg.reservationGuestId && seg.guestId && row.guestId === seg.guestId),
                                )
                                .map((row) =>
                                  row.direction === 'OUT'
                                    ? t('transferOut', { date: bakuDateDisplay(row.pickupOn) })
                                    : t('transferIn', { date: bakuDateDisplay(row.pickupOn) }),
                                )
                                .join(' · ');
                              return guestTransferTitle ? (
                                <span title={guestTransferTitle}>
                                  <Car
                                    className="h-4 w-4 shrink-0 text-[#2980B9]"
                                    aria-label={guestTransferTitle}
                                    role="img"
                                  />
                                </span>
                              ) : null;
                            })()}
                            {(() => {
                              const night = birthdayNightInStay(
                                seg.birthDate,
                                r.checkInDate,
                                r.checkOutDate,
                              );
                              const showCake =
                                night != null && birthdayIconVisible(night, todayBakuYmd());
                              const birthdayTitle = seg.birthDate
                                ? t('birthdayOn', { date: bakuDateDisplay(seg.birthDate) })
                                : t('birthday');
                              return showCake ? (
                                <span title={birthdayTitle}>
                                  <Cake
                                    className="h-4 w-4 shrink-0 text-amber-500"
                                    aria-label={birthdayTitle}
                                    role="img"
                                  />
                                </span>
                              ) : null;
                            })()}
                            <span
                              className={
                                seg.departed
                                  ? `${TEXT_MUTED_CLASS} line-through`
                                  : undefined
                              }
                            >
                              {seg.name}
                            </span>
                          </span>
                        ))}
                        {r.laundryOpen ? (
                          <span title={t('laundryOpen')}>
                            <Shirt
                              className="h-4 w-4 shrink-0 text-[#8E44AD]"
                              aria-label={t('laundryOpen')}
                              role="img"
                            />
                          </span>
                        ) : null}
                      </span>
                    );
                  },
                },
                {
                  key: 'arrival',
                  header: t('arrival'),
                  sortable: true,
                  sortValue: (r) => foListArrivalYmd(r),
                  render: (r) => bakuDateDisplay(foListArrivalYmd(r)),
                },
                {
                  key: 'departure',
                  header: t('departure'),
                  sortable: true,
                  sortValue: (r) => foListDepartureYmd(r),
                  render: (r) => bakuDateDisplay(foListDepartureYmd(r)),
                },
                {
                  key: 'type',
                  header: t('roomType'),
                  sortable: true,
                  render: (r) => r.roomType.code,
                },
                {
                  key: 'adult',
                  header: t('adult'),
                  sortable: true,
                  render: (r) => String(r.adults ?? 1),
                },
                {
                  key: 'children',
                  header: t('children'),
                  sortable: true,
                  render: (r) => String(childrenCount(r)),
                },
                {
                  key: 'state',
                  header: t('state'),
                  sortable: true,
                  render: (r) => tRes(r.status as 'CONFIRMED'),
                },
                {
                  key: 'notes',
                  header: t('notes'),
                  sortable: true,
                  render: (r) =>
                    r.hasNotes ? (
                      <button
                        type="button"
                        className="inline-flex items-center text-amber-700"
                        title={t('notes')}
                        aria-label={t('notes')}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId(r.id);
                        }}
                      >
                        <MessageSquare className="h-4 w-4 shrink-0" aria-hidden />
                      </button>
                    ) : (
                      '—'
                    ),
                },
                {
                  key: 'id',
                  header: t('resId'),
                  sortable: true,
                  render: (r) => (
                    <button
                      type="button"
                      className="font-mono text-[#2980B9] hover:underline"
                      title={t('resIdCopy')}
                      aria-label={t('resIdCopy')}
                      onClick={(e) => {
                        e.stopPropagation();
                        void copyResId(r.id);
                      }}
                    >
                      {r.id.slice(0, 8)}
                    </button>
                  ),
                },
              ]}
              rows={numberedRows as (NumberedRow & Record<string, unknown>)[]}
              rowKey={(r) => r.id}
              sort={sortKey && sortDir ? { key: sortKey, dir: sortDir } : null}
              onSortChange={(next) => {
                if (next.key === 'rowNo') return;
                setSortKey(next.key);
                setSortDir(next.dir);
                setPage(1);
              }}
              onRowClick={(r) => setSelectedId(r.id)}
              onRowDoubleClick={(r) => setCardId(r.id)}
              emptyMessage={loading ? tc('loading') : tc('empty')}
              pagination={false}
              paginationMode="server"
              embedded
              rowClassName={(r) =>
                [
                  ROW_BG[r.status] ?? '',
                  r.hasNotes ? 'ring-1 ring-inset ring-amber-300/80' : '',
                  r.id === selectedId ? 'ring-2 ring-inset ring-[#2980B9]' : '',
                ]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
            />
          </div>
        }
        footer={
          <ListPaginationFooter
            page={page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            labels={paginationLabels}
          />
        }
      />
      <ReservationCardModal
        open={Boolean(cardId) || createOpen}
        reservationId={createOpen ? null : cardId}
        onClose={() => {
          setCardId(null);
          setCreateOpen(false);
          void reload();
        }}
      />
    </div>
  );
}
