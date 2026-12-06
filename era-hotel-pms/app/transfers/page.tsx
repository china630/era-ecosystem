'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import {
  CatalogField,
  DatePicker,
  EraListFilterBar,
  FORM_INPUT_CLASS,
  useDebouncedValue,
  Field,
  FORM_STACK_CLASS,
  PRIMARY_BUTTON_CLASS,
  PageHeader,
  SECONDARY_BUTTON_CLASS,
  GHOST_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from '@era/satellite-kit/ui';
import { bakuDateDisplay, bakuDateTimeDisplay } from '@era/satellite-kit/time';
import { HotelDataGrid } from '@/components/HotelDataGrid';
import { EraModal, EraModalFooter } from '@/components/EraModal';
import { useAuth } from '@/hooks/useAuth';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { hotelDateKey } from '@/lib/hotel-calendar';

type Vehicle = {
  id: string;
  code: string;
  brand: string;
  licensePlate: string;
  driverName: string | null;
  maxSeats: number;
};

type TransferOrder = {
  id: string;
  direction: string;
  flightNo: string | null;
  pickupAt: string;
  vehicleType?: string | null;
  status: string;
  folioCharged: boolean;
  price: string;
  notes: string | null;
  vehicle: Vehicle | null;
  payerReservation?: {
    id: string;
    guest: { fullName: string };
    room: { roomNumber: string } | null;
  } | null;
  reservation: {
    id: string;
    guest: { fullName: string };
    room: { roomNumber: string } | null;
  };
  passengers: Array<{
    id: string;
    reservationId: string;
    reservationGuestId?: string | null;
    guestId?: string | null;
    guestName: string;
    reservation: {
      id: string;
      guest: { fullName: string };
      room: { roomNumber: string } | null;
    };
  }>;
};

type Reservation = {
  id: string;
  guest: { fullName: string };
  status: string;
  room: { roomNumber: string } | null;
};

type ManifestGuest = {
  reservationGuestId?: string | null;
  guestId?: string | null;
  name: string;
  selected: boolean;
  isPrimary?: boolean;
};

type ManifestStay = {
  reservationId: string;
  label: string;
  roomNumber: string | null;
  status: string;
  guests: ManifestGuest[];
};

const VEHICLE_TYPE_OPTIONS = [
  { value: 'SEDAN', labelKey: 'vehicleTypeSedan' },
  { value: 'SUV', labelKey: 'vehicleTypeSuv' },
  { value: 'MINIVAN', labelKey: 'vehicleTypeMinivan' },
  { value: 'MINIBUS', labelKey: 'vehicleTypeMinibus' },
  { value: 'BUS', labelKey: 'vehicleTypeBus' },
  { value: 'OTHER', labelKey: 'vehicleTypeOther' },
] as const;

const bookFormId = 'book-transfer-form';
const cancelFormId = 'cancel-transfer-form';

export default function TransfersPage() {
  const { can } = useAuth();
  const searchParams = useSearchParams();
  const guestIdFilter = searchParams.get('guestId');
  const reservationIdFilter = searchParams.get('reservationId');
  const hasFlightParam = searchParams.get('hasFlight') === '1' || searchParams.get('hasFlight') === 'true';
  const t = useTranslations('transfers');
  const tc = useTranslations('common');
  const [orders, setOrders] = useState<TransferOrder[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [reservationId, setReservationId] = useState('');
  const [direction, setDirection] = useState<'IN' | 'OUT'>('IN');
  const [flightNo, setFlightNo] = useState('');
  const [pickupDate, setPickupDate] = useState('');
  const [pickupTime, setPickupTime] = useState('12:00');
  const [price, setPrice] = useState('35');
  const [notes, setNotes] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [manifestStays, setManifestStays] = useState<ManifestStay[]>([]);
  const [addStayId, setAddStayId] = useState('');
  const [payerReservationId, setPayerReservationId] = useState('');
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [assignVehicleId, setAssignVehicleId] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, 300);
  const [boardDate, setBoardDate] = useState(() => hotelDateKey());
  const [statusFilter, setStatusFilter] = useState('');
  const [directionFilter, setDirectionFilter] = useState('');
  const [hasFlightOnly, setHasFlightOnly] = useState(hasFlightParam);
  const [modalOpen, setModalOpen] = useState(false);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setHasFlightOnly(hasFlightParam);
  }, [hasFlightParam]);

  const load = useCallback(async () => {
    const qParams = new URLSearchParams();
    if (guestIdFilter) qParams.set('guestId', guestIdFilter);
    if (reservationIdFilter) qParams.set('reservationId', reservationIdFilter);
    if (hasFlightOnly) qParams.set('hasFlight', '1');
    if (statusFilter) qParams.set('status', statusFilter);
    if (directionFilter) qParams.set('direction', directionFilter);
    const transferQ = qParams.toString() ? `?${qParams}` : '';
    const [transferRes, resRes] = await Promise.all([
      fetch(`/api/transfers${transferQ}`),
      fetch(
        guestIdFilter
          ? `/api/reservations?guestId=${encodeURIComponent(guestIdFilter)}`
          : '/api/reservations?status=CONFIRMED,OPTION,IN_HOUSE',
      ),
    ]);
    const transferData = await transferRes.json();
    const resData = await resRes.json();
    if (!transferRes.ok) {
      showApiError(transferData, tc('loadError'));
      return;
    }
    setOrders(transferData.orders ?? []);
    setVehicles(transferData.vehicles ?? []);
    setReservations(Array.isArray(resData) ? resData : []);
  }, [guestIdFilter, reservationIdFilter, hasFlightOnly, statusFilter, directionFilter, tc]);

  useEffect(() => {
    void load();
  }, [load]);

  function openBookModal() {
    setEditingOrderId(null);
    setReservationId('');
    setDirection('IN');
    setFlightNo('');
    setPickupDate(boardDate || hotelDateKey());
    setPickupTime('12:00');
    setPrice('35');
    setNotes('');
    setVehicleType('');
    setManifestStays([]);
    setAddStayId('');
    setPayerReservationId('');
    setModalOpen(true);
  }

  async function openEditModal(order: TransferOrder) {
    setEditingOrderId(order.id);
    setReservationId(order.reservation.id);
    setDirection(order.direction as 'IN' | 'OUT');
    setFlightNo(order.flightNo ?? '');
    setPickupDate(order.pickupAt.slice(0, 10));
    setPickupTime(order.pickupAt.slice(11, 16));
    setPrice(String(order.price));
    setNotes(order.notes ?? '');
    setVehicleType(order.vehicleType ?? '');
    setPayerReservationId(order.payerReservation?.id ?? order.reservation.id);
    setAddStayId('');
    const reservationIds = [...new Set(order.passengers.map((row) => row.reservationId))];
    const stays = await Promise.all(reservationIds.map((id) => loadManifestStay(id)));
    const selectedKeys = new Set(
      order.passengers.map(
        (row) => `${row.reservationId}:${row.reservationGuestId ?? ''}:${row.guestId ?? ''}:${row.guestName}`,
      ),
    );
    setManifestStays(
      stays.map((stay) => ({
        ...stay,
        guests: stay.guests.map((guest) => ({
          ...guest,
          selected: selectedKeys.has(
            `${stay.reservationId}:${guest.reservationGuestId ?? ''}:${guest.guestId ?? ''}:${guest.name}`,
          ),
        })),
      })),
    );
    setModalOpen(true);
  }

  const vehicleTypeLabel = useCallback(
    (value: string | null | undefined) =>
      VEHICLE_TYPE_OPTIONS.find((row) => row.value === value)?.labelKey
        ? t(VEHICLE_TYPE_OPTIONS.find((row) => row.value === value)!.labelKey)
        : '—',
    [t],
  );

  const loadManifestStay = useCallback(
    async (nextReservationId: string) => {
      const res = await fetch(`/api/reservations/${nextReservationId}/full`);
      const data = await res.json();
      if (!res.ok) {
        showApiError(data, tc('loadError'));
        throw new Error(typeof data?.error === 'string' ? data.error : tc('loadError'));
      }
      const pax = Array.isArray(data?.paxGuests) ? data.paxGuests : [];
      const guests: ManifestGuest[] =
        pax.length > 0
          ? pax
              .filter((row: any) => !row.departedAt)
              .map((row: any) => ({
                reservationGuestId: row.id ?? null,
                guestId: row.guestId ?? row.guest?.id ?? null,
                name:
                  [row.firstName, row.lastName].filter(Boolean).join(' ').trim() ||
                  row.guest?.fullName ||
                  data?.guest?.fullName ||
                  t('guest'),
                selected: true,
                isPrimary: Boolean(row.isPrimary),
              }))
          : [
              {
                guestId: data?.guestId ?? data?.guest?.id ?? null,
                name: data?.guest?.fullName || t('guest'),
                selected: true,
                isPrimary: true,
              },
            ];
      return {
        reservationId: data.id as string,
        label: `${data.guest?.fullName || t('guest')} · ${data.room?.roomNumber ?? '—'} · ${data.status}`,
        roomNumber: data.room?.roomNumber ?? null,
        status: data.status as string,
        guests,
      } satisfies ManifestStay;
    },
    [t, tc],
  );

  const upsertManifestStay = useCallback((stay: ManifestStay) => {
    setManifestStays((prev) => {
      const next = [...prev.filter((row) => row.reservationId !== stay.reservationId), stay];
      return next;
    });
    setPayerReservationId((prev) => prev || stay.reservationId);
  }, []);

  const toggleGuest = useCallback((reservationId: string, guestIndex: number, selected: boolean) => {
    setManifestStays((prev) =>
      prev.map((stay) =>
        stay.reservationId !== reservationId
          ? stay
          : {
              ...stay,
              guests: stay.guests.map((guest, index) =>
                index === guestIndex ? { ...guest, selected } : guest,
              ),
            },
      ),
    );
  }, []);

  const setStaySelection = useCallback((reservationId: string, selected: boolean) => {
    setManifestStays((prev) =>
      prev.map((stay) =>
        stay.reservationId !== reservationId
          ? stay
          : {
              ...stay,
              guests: stay.guests.map((guest) => ({ ...guest, selected })),
            },
      ),
    );
  }, []);

  const removeManifestStay = useCallback((reservationId: string) => {
    setManifestStays((prev) => prev.filter((stay) => stay.reservationId !== reservationId));
    setPayerReservationId((prev) => (prev === reservationId ? '' : prev));
  }, []);

  const visibleOrders = useMemo(() => {
    let list = orders;
    if (boardDate && !reservationIdFilter) {
      list = list.filter((o) => o.pickupAt.slice(0, 10) === boardDate);
    }
    const qq = debouncedQ.trim().toLowerCase();
    if (!qq) return list;
    return list.filter((o) =>
      `${o.passengers.map((p) => `${p.guestName} ${p.reservation.room?.roomNumber ?? ''}`).join(' ')} ${
        o.flightNo ?? ''
      } ${o.status} ${o.direction}`
        .toLowerCase()
        .includes(qq),
    );
  }, [orders, debouncedQ, boardDate, reservationIdFilter]);

  function statusLabel(s: string) {
    const map: Record<string, string> = {
      BOOKED: t('statusBooked'),
      CONFIRMED: t('statusConfirmed'),
      DONE: t('statusDone'),
      CANCELLED: t('statusCancelled'),
    };
    return map[s] ?? s;
  }

  function printDriverSheet() {
    const rows = visibleOrders
      .filter((o) => o.status !== 'CANCELLED')
      .map((o) => {
        const passengersByRoom = new Map<string, string[]>();
        for (const passenger of o.passengers) {
          const roomKey = passenger.reservation.room?.roomNumber ?? '—';
          const list = passengersByRoom.get(roomKey) ?? [];
          list.push(passenger.guestName);
          passengersByRoom.set(roomKey, list);
        }
        const passengerRows = [...passengersByRoom.entries()]
          .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
          .map(
            ([roomNumber, names]) => `
          <tr>
            <td>${roomNumber}</td>
            <td>${names.join(', ')}</td>
          </tr>`,
          )
          .join('');
        return `
        <tbody class="trip-block">
          <tr class="trip-header">
            <td>${bakuDateTimeDisplay(o.pickupAt)}</td>
            <td>${o.direction === 'IN' ? t('directionIn') : t('directionOut')}</td>
            <td>${o.flightNo ?? '—'}</td>
            <td>${vehicleTypeLabel(o.vehicleType)}</td>
            <td>${o.vehicle ? `${o.vehicle.code} / ${o.vehicle.driverName ?? '—'}` : '—'}</td>
            <td>${statusLabel(o.status)}</td>
          </tr>
          <tr class="trip-subhead">
            <th>${t('room')}</th>
            <th>${t('guest')}</th>
          </tr>
          ${passengerRows || `<tr><td>—</td><td>${t('empty')}</td></tr>`}
        </tbody>`;
      })
      .join('');
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!DOCTYPE html><html><head><title>${t('driverSheetTitle')}</title>
      <style>
        body{font-family:Segoe UI,Arial,sans-serif;padding:24px;color:#222}
        h1{font-size:18px;margin:0 0 4px} h2{font-size:13px;font-weight:normal;color:#666;margin:0 0 16px}
        table{width:100%;border-collapse:collapse;font-size:12px}
        th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}
        th{background:#f5f5f5}
        .trip-header td{background:#eef6ff;font-weight:600}
        .trip-subhead th{background:#fafafa}
        .trip-block + .trip-block .trip-header td{border-top-width:2px}
        @media print{button{display:none}}
      </style></head><body>
      <h1>${t('driverSheetTitle')}</h1>
      <h2>${bakuDateDisplay(boardDate)}</h2>
      <table><thead><tr>
        <th>${t('pickupAt')}</th><th>${t('direction')}</th><th>${t('flightNo')}</th>
        <th>${t('vehicleType')}</th><th>${t('vehicle')}</th><th>${tc('status')}</th>
      </tr></thead>${rows || `<tbody><tr><td colspan="6">${t('empty')}</td></tr></tbody>`}</table>
      <script>window.onload=()=>window.print()</script>
      </body></html>`);
    w.document.close();
  }

  if (!can(PERMISSIONS.TRANSFERS_WRITE)) {
    return <p className="text-sm text-[#7F8C8D]">{tc('accessDenied')}</p>;
  }

  async function saveTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!reservationId || !pickupDate || !pickupTime || !price) {
      showApiError({ error: t('missingFields') });
      return;
    }
    const passengers = manifestStays.flatMap((stay) =>
      stay.guests
        .filter((guest) => guest.selected)
        .map((guest) => ({
          reservationId: stay.reservationId,
          reservationGuestId: guest.reservationGuestId ?? undefined,
          guestId: guest.guestId ?? undefined,
          guestName: guest.name,
        })),
    );
    if (passengers.length === 0) {
      showApiError({ error: t('passengerRequired') });
      return;
    }
    setBusy(true);
    const res = await fetch(editingOrderId ? `/api/transfers/${editingOrderId}` : '/api/transfers', {
      method: editingOrderId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(editingOrderId ? { action: 'update' } : {}),
        reservationId,
        payerReservationId: payerReservationId || reservationId,
        direction,
        flightNo: flightNo || undefined,
        pickupAt: new Date(`${pickupDate}T${pickupTime}`).toISOString(),
        vehicleType: vehicleType || undefined,
        passengers,
        price: Number(price),
        notes: notes || undefined,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      showApiError(data, tc('error'));
      return;
    }
    showSuccess(editingOrderId ? t('updated') : t('booked'));
    setModalOpen(false);
    setEditingOrderId(null);
    await load();
  }

  async function assign(orderId: string) {
    const vehicleId = assignVehicleId[orderId];
    if (!vehicleId) {
      showApiError({ error: t('selectVehicle') });
      return;
    }
    const res = await fetch(`/api/transfers/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'assign', vehicleId }),
    });
    const data = await res.json();
    if (!res.ok) {
      showApiError(data, tc('error'));
      return;
    }
    showSuccess(t('assigned'));
    await load();
  }

  async function complete(orderId: string) {
    const res = await fetch(`/api/transfers/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'complete' }),
    });
    const data = await res.json();
    if (!res.ok) {
      showApiError(data, tc('error'));
      return;
    }
    showSuccess(t('completed'));
    await load();
  }

  async function confirmCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelId) return;
    setBusy(true);
    const res = await fetch(`/api/transfers/${cancelId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'cancel' }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      showApiError(data, tc('error'));
      return;
    }
    showSuccess(t('cancelled'));
    setCancelId(null);
    await load();
  }

  return (
    <>
      <PageHeader
        title={t('title')}
        subtitle={hasFlightOnly ? t('subtitleAirport') : t('subtitle')}
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={printDriverSheet}>
              {t('printDriverSheet')}
            </button>
            <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={openBookModal}>
              <Plus className="h-4 w-4" aria-hidden />
              {t('book')}
            </button>
          </div>
        }
      />

      <EraListFilterBar
        resetLabel={tc('filterReset')}
        onReset={() => {
          setQ('');
          setBoardDate(hotelDateKey());
          setStatusFilter('');
          setDirectionFilter('');
          setHasFlightOnly(false);
        }}
      >
        <DatePicker
          label={t('boardDate')}
          value={boardDate}
          onChange={setBoardDate}
          placeholder={tc('datePlaceholder')}
          openCalendarLabel={tc('openCalendar')}
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={tc('status')}
          value={statusFilter}
          onChange={(v) => setStatusFilter(String(v))}
          options={[
            { value: '', label: t('statusAll') },
            { value: 'BOOKED', label: t('statusBooked') },
            { value: 'CONFIRMED', label: t('statusConfirmed') },
            { value: 'DONE', label: t('statusDone') },
            { value: 'CANCELLED', label: t('statusCancelled') },
          ]}
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={t('direction')}
          value={directionFilter}
          onChange={(v) => setDirectionFilter(String(v))}
          options={[
            { value: '', label: t('directionAll') },
            { value: 'IN', label: t('directionIn') },
            { value: 'OUT', label: t('directionOut') },
          ]}
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={t('hasFlight')}
          value={hasFlightOnly ? '1' : ''}
          onChange={(v) => setHasFlightOnly(String(v) === '1')}
          options={[
            { value: '', label: t('allTransfers') },
            { value: '1', label: t('withFlight') },
          ]}
        />
        <Field label={tc('search')} preset="longText" value={q} onChange={(e) => setQ(e.target.value)} />
      </EraListFilterBar>

      <HotelDataGrid<TransferOrder & Record<string, unknown>>
        columns={[
          {
            key: 'pickup',
            header: t('pickupAt'),
            render: (o) => bakuDateTimeDisplay(o.pickupAt),
          },
          {
            key: 'guest',
            header: t('guest'),
            render: (o) => (
              <div className="space-y-1">
                {o.passengers.map((p) => (
                  <div key={p.id} className="text-[12px] leading-5">
                    {p.guestName} · {p.reservation.room?.roomNumber ?? '—'}
                  </div>
                ))}
              </div>
            ),
          },
          {
            key: 'direction',
            header: t('direction'),
            render: (o) => (o.direction === 'IN' ? t('directionIn') : t('directionOut')),
          },
          {
            key: 'flight',
            header: t('flightNo'),
            render: (o) => o.flightNo ?? '—',
          },
          {
            key: 'vehicleType',
            header: t('vehicleType'),
            render: (o) => vehicleTypeLabel(o.vehicleType),
          },
          {
            key: 'vehicle',
            header: t('vehicle'),
            render: (o) =>
              o.vehicle
                ? `${o.vehicle.code} (${o.vehicle.licensePlate})`
                : o.status === 'BOOKED'
                  ? (
                      <CatalogField
                        kind="ENTITY_REF"
                        label={t('vehicle')}
                        value={assignVehicleId[o.id] ?? ''}
                        onChange={(v) =>
                          setAssignVehicleId((prev) => ({
                            ...prev,
                            [o.id]: String(v ?? ''),
                          }))
                        }
                        options={vehicles.map((v) => ({
                          value: v.id,
                          label: `${v.code} — ${v.brand}`,
                        }))}
                        emptyLabel={tc('select')}
                      />
                    )
                  : '—',
          },
          { key: 'price', header: t('price') },
          {
            key: 'status',
            header: tc('status'),
            render: (o) => (
              <span>
                {statusLabel(o.status)}
                {o.folioCharged && o.status === 'DONE' ? ` · ${t('charged')}` : ''}
              </span>
            ),
          },
          {
            key: 'actions',
            header: tc('actions'),
            render: (o) => (
              <div className="flex flex-wrap gap-1">
                {['BOOKED', 'CONFIRMED'].includes(o.status) ? (
                  <button type="button" className={GHOST_BUTTON_CLASS} onClick={() => void openEditModal(o)}>
                    {t('edit')}
                  </button>
                ) : null}
                {o.status === 'BOOKED' && !o.vehicle ? (
                  <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void assign(o.id)}>
                    {t('assign')}
                  </button>
                ) : null}
                {['BOOKED', 'CONFIRMED'].includes(o.status) ? (
                  <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void complete(o.id)}>
                    {t('complete')}
                  </button>
                ) : null}
                {['BOOKED', 'CONFIRMED', 'DONE'].includes(o.status) ? (
                  <button type="button" className={GHOST_BUTTON_CLASS} onClick={() => setCancelId(o.id)}>
                    {t('cancel')}
                  </button>
                ) : null}
              </div>
            ),
          },
        ]}
        rows={visibleOrders}
        rowKey={(r) => r.id}
        emptyMessage={t('empty')}
      />

      <EraModal
        open={modalOpen}
        title={editingOrderId ? t('editTransfer') : t('bookTransfer')}
        onClose={() => setModalOpen(false)}
        footer={
          <EraModalFooter
            formId={bookFormId}
            onCancel={() => setModalOpen(false)}
            busy={busy}
            submitLabel={editingOrderId ? tc('save') : t('book')}
          />
        }
      >
        <form id={bookFormId} onSubmit={saveTransfer} className={FORM_STACK_CLASS}>
          <CatalogField
            kind="ENTITY_REF"
            label={t('guestStay')}
            value={reservationId}
            onChange={(v) => {
              const next = String(v ?? '');
              setReservationId(next);
              setManifestStays([]);
              setPayerReservationId(next);
              if (!next) return;
              void loadManifestStay(next).then((stay) => upsertManifestStay(stay)).catch(() => undefined);
            }}
            options={reservations.map((r) => ({
              value: r.id,
              label: `${r.guest.fullName} · ${r.room?.roomNumber ?? '—'} · ${r.status}`,
            }))}
            required
            emptyLabel={null}
          />
          <CatalogField
            kind="CLOSED_SMALL"
            label={t('direction')}
            value={direction}
            onChange={(v) => setDirection(String(v) as 'IN' | 'OUT')}
            options={[
              { value: 'IN', label: t('directionIn') },
              { value: 'OUT', label: t('directionOut') },
            ]}
          />
          <Field label={t('flightNo')} preset="code" value={flightNo} onChange={(e) => setFlightNo(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <DatePicker
              label={t('pickupAt')}
              value={pickupDate}
              onChange={setPickupDate}
              placeholder={tc('datePlaceholder')}
              openCalendarLabel={tc('openCalendar')}
              required
            />
            <Field
              label={tc('time')}
              preset="time"
              type="time"
              value={pickupTime}
              onChange={(e) => setPickupTime(e.target.value)}
              required
            />
          </div>
          <CatalogField
            kind="CLOSED_SMALL"
            label={t('vehicleType')}
            value={vehicleType}
            onChange={(v) => setVehicleType(String(v ?? ''))}
            options={VEHICLE_TYPE_OPTIONS.map((row) => ({
              value: row.value,
              label: t(row.labelKey),
            }))}
          />
          <Field
            label={t('price')}
            preset="amount"
            type="number"
            min={0}
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            required
          />
          <Field label={t('notes')} preset="longText" value={notes} onChange={(e) => setNotes(e.target.value)} />
          {reservationId ? (
            <>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                <CatalogField
                  kind="ENTITY_REF"
                  label={t('addStay')}
                  value={addStayId}
                  onChange={(v) => setAddStayId(String(v ?? ''))}
                  options={reservations
                    .filter(
                      (row) =>
                        row.id !== reservationId &&
                        !manifestStays.some((stay) => stay.reservationId === row.id),
                    )
                    .map((r) => ({
                      value: r.id,
                      label: `${r.guest.fullName} · ${r.room?.roomNumber ?? '—'} · ${r.status}`,
                    }))}
                />
                <div className="flex items-end">
                  <button
                    type="button"
                    className={SECONDARY_BUTTON_CLASS}
                    onClick={() => {
                      if (!addStayId) return;
                      void loadManifestStay(addStayId)
                        .then((stay) => {
                          upsertManifestStay(stay);
                          setAddStayId('');
                        })
                        .catch(() => undefined);
                    }}
                  >
                    {t('addSelectedStay')}
                  </button>
                </div>
              </div>
              <CatalogField
                kind="ENTITY_REF"
                label={t('payerStay')}
                value={payerReservationId}
                onChange={(v) => setPayerReservationId(String(v ?? ''))}
                options={manifestStays.map((stay) => ({
                  value: stay.reservationId,
                  label: stay.label,
                }))}
                required
              />
              <div className="space-y-3 rounded-lg border border-[#D5DADF] p-3">
                <div className="text-[13px] font-medium text-[#34495E]">{t('passengers')}</div>
                {manifestStays.map((stay) => (
                  <div key={stay.reservationId} className="space-y-2 rounded-md border border-[#E5E7EB] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[12px] font-medium text-[#34495E]">{stay.label}</div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={GHOST_BUTTON_CLASS}
                          onClick={() => setStaySelection(stay.reservationId, true)}
                        >
                          {t('selectAllGuests')}
                        </button>
                        <button
                          type="button"
                          className={GHOST_BUTTON_CLASS}
                          onClick={() => setStaySelection(stay.reservationId, false)}
                        >
                          {t('clearAllGuests')}
                        </button>
                        {stay.reservationId !== reservationId ? (
                          <button
                            type="button"
                            className={GHOST_BUTTON_CLASS}
                            onClick={() => removeManifestStay(stay.reservationId)}
                          >
                            {t('removeStay')}
                          </button>
                        ) : null}
                      </div>
                    </div>
                    <div className="space-y-2">
                      {stay.guests.map((guest, index) => (
                        <label key={`${stay.reservationId}-${guest.reservationGuestId ?? guest.guestId ?? guest.name}-${index}`} className="flex items-center gap-2 text-[13px] text-[#34495E]">
                          <input
                            className={FORM_INPUT_CLASS}
                            type="checkbox"
                            checked={guest.selected}
                            onChange={(e) => toggleGuest(stay.reservationId, index, e.target.checked)}
                          />
                          <span>{guest.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </form>
      </EraModal>

      <EraModal
        open={!!cancelId}
        title={t('cancel')}
        onClose={() => setCancelId(null)}
        footer={
          <EraModalFooter
            formId={cancelFormId}
            onCancel={() => setCancelId(null)}
            busy={busy}
            submitLabel={t('cancel')}
          />
        }
      >
        <form id={cancelFormId} onSubmit={confirmCancel} className={FORM_STACK_CLASS}>
          <p className="text-[13px]">{t('confirmCancel')}</p>
        </form>
      </EraModal>
    </>
  );
}
