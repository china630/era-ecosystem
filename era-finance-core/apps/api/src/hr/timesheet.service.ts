import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  forwardRef,
} from "@nestjs/common";
import {
  AbsencePayFormula,
  Decimal,
  TimesheetEntryType,
  TimesheetStatus,
} from "@erafinance/database";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { OrchestratorMdmClientService } from "../orchestrator/orchestrator-mdm-client.service";
import { SubscriptionAccessService } from "../subscription/subscription-access.service";
import { enrichEmployeesWithMdm } from "./employee-person.util";
import { HrCalendarService } from "./hr-calendar.service";
import type { TimesheetBatchItemDto } from "./dto/timesheet-batch.dto";
import { MgmtLaborDeltaService } from "./mgmt-labor-delta.service";
import {
  aggregateMinuteHours,
  entryHasCpMinutes,
} from "./payroll-minute-premiums";

function monthBoundsUtc(year: number, month: number): { start: Date; end: Date; lastDay: number } {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const start = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0, 0));
  const end = new Date(Date.UTC(year, month - 1, lastDay, 12, 0, 0, 0));
  return { start, end, lastDay };
}

function dayDateUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function timesheetEntryTypeForAbsenceFormula(
  formula: AbsencePayFormula,
): TimesheetEntryType {
  switch (formula) {
    case AbsencePayFormula.SICK_LEAVE_STAJ:
      return TimesheetEntryType.SICK;
    case AbsencePayFormula.UNPAID_RECORD:
      return TimesheetEntryType.OFF;
    case AbsencePayFormula.LABOR_LEAVE_304:
    default:
      return TimesheetEntryType.VACATION;
  }
}

function defaultHoursForType(t: TimesheetEntryType): Decimal {
  if (t === TimesheetEntryType.OFF) {
    return new Decimal(0);
  }
  return new Decimal(8);
}

@Injectable()
export class TimesheetService {
  private readonly logger = new Logger(TimesheetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly calendar: HrCalendarService,
    private readonly mdm: OrchestratorMdmClientService,
    private readonly subscriptionAccess: SubscriptionAccessService,
    private readonly audit: AuditService,
    @Optional()
    @Inject(forwardRef(() => MgmtLaborDeltaService))
    private readonly mgmtLaborDelta?: MgmtLaborDeltaService,
  ) {}

  /** Best-effort Wave 5 MGMT labor delta after timesheet APPROVED. */
  private scheduleMgmtLaborDeltaRebuild(
    organizationId: string,
    year: number,
    month: number,
  ) {
    if (!this.mgmtLaborDelta) return;
    void this.mgmtLaborDelta.rebuild(organizationId, year, month).catch((err) => {
      this.logger.warn(
        `MgmtLaborDelta rebuild skipped org=${organizationId} ${year}-${month}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    });
  }

  private async isCpAttendanceMaster(organizationId: string): Promise<boolean> {
    return this.subscriptionAccess.hasModule(organizationId, "platform_workforce");
  }

  private async assertFinanceWritable(organizationId: string) {
    if (await this.isCpAttendanceMaster(organizationId)) {
      throw new ConflictException({
        statusCode: 409,
        code: "TIMESHEET_MASTER_IS_CP",
        message:
          "Attendance is mastered in Control Plane Workforce. Edit Workspace → Workforce → Timesheets.",
      });
    }
  }

  async findByMonthIfExists(
    organizationId: string,
    year: number,
    month: number,
    departmentId?: string,
  ) {
    if (!Number.isFinite(year) || year < 1900 || year > 2100) {
      throw new BadRequestException("year must be 1900–2100");
    }
    if (month < 1 || month > 12) {
      throw new BadRequestException("month must be 1–12");
    }
    /** findFirst: prismaTenantExtension ломает findUnique по составному unique (merge AND). */
    const ts = await this.prisma.timesheet.findFirst({
      where: { organizationId, year, month },
    });
    if (!ts) {
      const attendanceMaster = (await this.isCpAttendanceMaster(organizationId))
        ? "cp"
        : "finance";
      return { timesheet: null, employees: [], entries: [], attendanceMaster };
    }
    return this.getFull(organizationId, ts.id, departmentId);
  }

  async getOrCreate(
    organizationId: string,
    year: number,
    month: number,
    departmentId?: string,
  ) {
    if (!Number.isFinite(year) || year < 1900 || year > 2100) {
      throw new BadRequestException("year must be 1900–2100");
    }
    if (month < 1 || month > 12) {
      throw new BadRequestException("month must be 1–12");
    }
    /** см. findByMonthIfExists — findFirst из‑за prismaTenantExtension */
    let ts = await this.prisma.timesheet.findFirst({
      where: { organizationId, year, month },
    });
    if (!ts) {
      ts = await this.prisma.timesheet.create({
        data: { organizationId, year, month, status: TimesheetStatus.DRAFT },
      });
    }
    return this.getFull(organizationId, ts.id, departmentId);
  }

  /**
   * CP WORKFORCE_TIMESHEET_APPROVED handoff: set Finance header APPROVED without
   * going through assertFinanceWritable (CP remains attendance SoR).
   * Idempotent when already APPROVED. Returns timesheet id or null if missing.
   */
  async markApprovedFromCpMirror(
    organizationId: string,
    year: number,
    month: number,
  ): Promise<string | null> {
    const ts = await this.prisma.timesheet.findFirst({
      where: { organizationId, year, month },
      select: { id: true, status: true },
    });
    if (!ts) return null;
    if (ts.status === TimesheetStatus.APPROVED) return ts.id;
    await this.prisma.timesheet.update({
      where: { id: ts.id },
      data: { status: TimesheetStatus.APPROVED },
    });
    this.logger.log(
      `Finance timesheet ${ts.id} marked APPROVED from CP mirror (${year}-${month})`,
    );
    this.scheduleMgmtLaborDeltaRebuild(organizationId, year, month);
    return ts.id;
  }

  async getFull(
    organizationId: string,
    timesheetId: string,
    departmentId?: string,
  ) {
    const ts = await this.prisma.timesheet.findFirst({
      where: { id: timesheetId, organizationId },
    });
    if (!ts) throw new NotFoundException("Timesheet not found");
    const rawEmployees = await this.prisma.employee.findMany({
      where: {
        organizationId,
        ...(departmentId ? { jobPosition: { departmentId } } : {}),
      },
      orderBy: [{ hireDate: "asc" }, { createdAt: "asc" }],
      select: { id: true, globalPersonId: true },
    });
    const employees = await enrichEmployeesWithMdm(
      this.mdm,
      organizationId,
      rawEmployees,
    );
    const employeeIds = employees.map((e) => e.id);
    const entries = await this.prisma.timesheetEntry.findMany({
      where: {
        timesheetId,
        ...(departmentId ? { employeeId: { in: employeeIds } } : {}),
      },
      orderBy: [{ employeeId: "asc" }, { dayDate: "asc" }],
    });
    const entriesJson = entries.map((e) => ({
      ...e,
      hours: e.hours != null ? e.hours.toString() : "0",
    }));
    const attendanceMaster = (await this.isCpAttendanceMaster(organizationId))
      ? "cp"
      : "finance";
    return { timesheet: ts, employees, entries: entriesJson, attendanceMaster };
  }

  private assertDraft(ts: { status: TimesheetStatus }) {
    if (ts.status !== TimesheetStatus.DRAFT) {
      throw new ForbiddenException("Табель утверждён и доступен только для чтения");
    }
  }

  async autofill(
    organizationId: string,
    timesheetId: string,
    departmentId?: string,
  ) {
    const ts = await this.prisma.timesheet.findFirst({
      where: { id: timesheetId, organizationId },
    });
    if (!ts) throw new NotFoundException("Timesheet not found");
    await this.assertFinanceWritable(organizationId);
    this.assertDraft(ts);
    const { year, month } = ts;
    const { lastDay } = monthBoundsUtc(year, month);
    const employees = await this.prisma.employee.findMany({
      where: {
        organizationId,
        ...(departmentId ? { jobPosition: { departmentId } } : {}),
      },
      select: { id: true },
    });
    await this.prisma.$transaction(async (tx) => {
      for (const emp of employees) {
        for (let d = 1; d <= lastDay; d++) {
          const dayDate = dayDateUtc(year, month, d);
          const existing = await tx.timesheetEntry.findUnique({
            where: {
              timesheetId_employeeId_dayDate: {
                timesheetId,
                employeeId: emp.id,
                dayDate,
              },
            },
          });
          if (existing?.lockedFromAbsence) {
            continue;
          }
          const work = await this.calendar.isWorkingDay(isoDay(dayDate));
          const type = work ? TimesheetEntryType.WORK : TimesheetEntryType.OFF;
          const hours = defaultHoursForType(type);
          await tx.timesheetEntry.upsert({
            where: {
              timesheetId_employeeId_dayDate: {
                timesheetId,
                employeeId: emp.id,
                dayDate,
              },
            },
            create: {
              timesheetId,
              employeeId: emp.id,
              dayDate,
              type,
              hours,
              lockedFromAbsence: false,
            },
            update: { type, hours, lockedFromAbsence: false },
          });
        }
      }
    });
    return this.getFull(organizationId, timesheetId, departmentId);
  }

  async syncAbsences(
    organizationId: string,
    timesheetId: string,
    departmentId?: string,
  ) {
    const ts = await this.prisma.timesheet.findFirst({
      where: { id: timesheetId, organizationId },
    });
    if (!ts) throw new NotFoundException("Timesheet not found");
    await this.assertFinanceWritable(organizationId);
    this.assertDraft(ts);
    const { year, month } = ts;
    const { start: monthStart, end: monthEnd, lastDay } = monthBoundsUtc(year, month);

    const absences = await this.prisma.absence.findMany({
      where: {
        organizationId,
        approved: true,
        startDate: { lte: monthEnd },
        endDate: { gte: monthStart },
        ...(departmentId
          ? { employee: { jobPosition: { departmentId } } }
          : {}),
      },
      include: { absenceType: true },
    });

    const startIso = isoDay(monthStart);
    const endIso = isoDay(monthEnd);

    await this.prisma.$transaction(async (tx) => {
      for (const a of absences) {
        const t = timesheetEntryTypeForAbsenceFormula(a.absenceType.formula);
        const hours = defaultHoursForType(t);
        const absFrom = isoDay(a.startDate);
        const absTo = isoDay(a.endDate);
        for (let d = 1; d <= lastDay; d++) {
          const dayDate = dayDateUtc(year, month, d);
          const di = isoDay(dayDate);
          if (di < absFrom || di > absTo || di < startIso || di > endIso) {
            continue;
          }
          await tx.timesheetEntry.upsert({
            where: {
              timesheetId_employeeId_dayDate: {
                timesheetId,
                employeeId: a.employeeId,
                dayDate,
              },
            },
            create: {
              timesheetId,
              employeeId: a.employeeId,
              dayDate,
              type: t,
              hours,
              lockedFromAbsence: true,
            },
            update: {
              type: t,
              hours,
              lockedFromAbsence: true,
            },
          });
        }
      }
    });
    return this.getFull(organizationId, timesheetId, departmentId);
  }

  async batchUpdate(
    organizationId: string,
    timesheetId: string,
    batches: TimesheetBatchItemDto[],
    departmentId?: string,
  ) {
    const ts = await this.prisma.timesheet.findFirst({
      where: { id: timesheetId, organizationId },
    });
    if (!ts) throw new NotFoundException("Timesheet not found");
    await this.assertFinanceWritable(organizationId);
    this.assertDraft(ts);
    const { year, month } = ts;
    const { lastDay } = monthBoundsUtc(year, month);

    await this.prisma.$transaction(async (tx) => {
      for (const b of batches) {
        if (b.fromDay > b.toDay) {
          throw new BadRequestException("fromDay не может быть больше toDay");
        }
        if (b.fromDay < 1 || b.toDay > lastDay) {
          throw new BadRequestException("Диапазон дней выходит за пределы месяца");
        }
        const emp = await tx.employee.findFirst({
          where: {
            id: b.employeeId,
            organizationId,
            ...(departmentId ? { jobPosition: { departmentId } } : {}),
          },
        });
        if (!emp) {
          throw new BadRequestException(`Сотрудник ${b.employeeId} не найден`);
        }
        const hrs =
          b.hours != null
            ? new Decimal(b.hours)
            : defaultHoursForType(b.type);
        const nightHrs = new Decimal(b.nightHours ?? 0);
        const eveningHrs = new Decimal(b.eveningHours ?? 0);
        const overtimeHrs = new Decimal(b.overtimeHours ?? 0);
        for (let d = b.fromDay; d <= b.toDay; d++) {
          const dayDate = dayDateUtc(year, month, d);
          const existing = await tx.timesheetEntry.findUnique({
            where: {
              timesheetId_employeeId_dayDate: {
                timesheetId,
                employeeId: b.employeeId,
                dayDate,
              },
            },
          });
          if (existing?.lockedFromAbsence) {
            continue;
          }
          await tx.timesheetEntry.upsert({
            where: {
              timesheetId_employeeId_dayDate: {
                timesheetId,
                employeeId: b.employeeId,
                dayDate,
              },
            },
            create: {
              timesheetId,
              employeeId: b.employeeId,
              dayDate,
              type: b.type,
              hours: hrs,
              nightHours: nightHrs,
              eveningHours: eveningHrs,
              overtimeHours: overtimeHrs,
              lockedFromAbsence: false,
            },
            update: {
              type: b.type,
              hours: hrs,
              nightHours: nightHrs,
              eveningHours: eveningHrs,
              overtimeHours: overtimeHrs,
              lockedFromAbsence: false,
            },
          });
        }
      }
    });
    return this.getFull(organizationId, timesheetId, departmentId);
  }

  async approve(
    organizationId: string,
    timesheetId: string,
    departmentId?: string,
  ) {
    const ts = await this.prisma.timesheet.findFirst({
      where: { id: timesheetId, organizationId },
    });
    if (!ts) throw new NotFoundException("Timesheet not found");
    await this.assertFinanceWritable(organizationId);
    if (ts.status === TimesheetStatus.APPROVED) {
      throw new ConflictException("Табель уже утверждён");
    }
    if (departmentId) {
      const outOfScope = await this.prisma.timesheetEntry.findFirst({
        where: {
          timesheetId,
          employee: {
            jobPosition: {
              departmentId: { not: departmentId },
            },
          },
        },
        select: { id: true },
      });
      if (outOfScope) {
        throw new ForbiddenException(
          "DEPARTMENT_HEAD can approve timesheet only for own department scope",
        );
      }
    }
    await this.prisma.timesheet.update({
      where: { id: timesheetId },
      data: { status: TimesheetStatus.APPROVED },
    });
    this.scheduleMgmtLaborDeltaRebuild(organizationId, ts.year, ts.month);
    return this.getFull(organizationId, timesheetId, departmentId);
  }

  async massApprove(
    organizationId: string,
    timesheetId: string,
    employeeIds: string[],
    departmentId?: string,
  ) {
    const ts = await this.prisma.timesheet.findFirst({
      where: { id: timesheetId, organizationId },
    });
    if (!ts) throw new NotFoundException("Timesheet not found");
    await this.assertFinanceWritable(organizationId);
    if (ts.status === TimesheetStatus.APPROVED) {
      throw new ConflictException("Табель уже утверждён");
    }
    const uniqueIds = [...new Set(employeeIds.map((x) => x.trim()).filter(Boolean))];
    if (uniqueIds.length === 0) {
      throw new BadRequestException("employeeIds must not be empty");
    }

    const scopedEmployees = await this.prisma.employee.findMany({
      where: {
        organizationId,
        id: { in: uniqueIds },
        ...(departmentId ? { jobPosition: { departmentId } } : {}),
      },
      select: { id: true },
    });
    if (scopedEmployees.length !== uniqueIds.length) {
      throw new ForbiddenException(
        "DEPARTMENT_HEAD can approve timesheet only for own department scope",
      );
    }

    const t0 = Date.now();
    for (const employeeId of uniqueIds) {
      await this.audit.appendTenantAuditChainEntry({
        organizationId,
        userId: null,
        entityType: "Timesheet",
        entityId: timesheetId,
        action: "MASS_APPROVE_EMPLOYEE",
        newValues: { employeeId },
        changes: { source: "TimesheetService.massApprove" },
      });
    }
    const elapsedMs = Date.now() - t0;
    if (uniqueIds.length >= 100) {
      this.logger.log(
        `Timesheet massApprove: timesheetId=${timesheetId} employees=${uniqueIds.length} auditRowsMs=${elapsedMs}`,
      );
    }
    return this.getFull(organizationId, timesheetId, departmentId);
  }

  /** Агрегаты по сотруднику для импорта в ведомость + mix для brüt ə/h (TK AР). */
  async summarizeForPayroll(timesheetId: string, organizationId: string) {
    const ts = await this.prisma.timesheet.findFirst({
      where: { id: timesheetId, organizationId, status: TimesheetStatus.APPROVED },
    });
    if (!ts) {
      throw new BadRequestException("Табель не найден или не утверждён");
    }
    const entries = await this.prisma.timesheetEntry.findMany({
      where: { timesheetId, deletedAt: null },
    });
    const { year, month } = ts;
    const normWorkingDays = await this.calendar.countWorkingDaysInMonth(year, month);

    const byEmp = new Map<
      string,
      { work: number; vacation: number; sick: number; businessTrip: number }
    >();
    const mixEmp = new Map<
      string,
      { workBizWorkingDays: number; vacationCalendarDays: number }
    >();
    const hoursEmp = new Map<
      string,
      { hours: Decimal; night: Decimal; evening: Decimal; overtime: Decimal }
    >();
    const minutesEmp = new Map<
      string,
      {
        useMinutes: boolean;
        entries: Array<{
          normalMinutes: number | null;
          shortfallMinutes: number | null;
          overtimeMinutes: number | null;
          nightMinutes: number | null;
          restDayMinutes: number | null;
          holidayMinutes: number | null;
          hourlyLeaveMinutes: number | null;
          breakMinutes: number | null;
          hourlyLeavePaid: boolean;
          lockedFromAbsence: boolean;
          entryType: string;
        }>;
      }
    >();

    for (const e of entries) {
      let row = byEmp.get(e.employeeId);
      if (!row) {
        row = { work: 0, vacation: 0, sick: 0, businessTrip: 0 };
        byEmp.set(e.employeeId, row);
      }
      let hrs = hoursEmp.get(e.employeeId);
      if (!hrs) {
        hrs = {
          hours: new Decimal(0),
          night: new Decimal(0),
          evening: new Decimal(0),
          overtime: new Decimal(0),
        };
        hoursEmp.set(e.employeeId, hrs);
      }
      hrs.hours = hrs.hours.add(e.hours);
      hrs.night = hrs.night.add(e.nightHours ?? 0);
      hrs.evening = hrs.evening.add(e.eveningHours ?? 0);
      hrs.overtime = hrs.overtime.add(e.overtimeHours ?? 0);

      let minBucket = minutesEmp.get(e.employeeId);
      if (!minBucket) {
        minBucket = { useMinutes: false, entries: [] };
        minutesEmp.set(e.employeeId, minBucket);
      }
      const minuteFields = {
        normalMinutes: e.normalMinutes ?? null,
        shortfallMinutes: e.shortfallMinutes ?? null,
        overtimeMinutes: e.overtimeMinutes ?? null,
        nightMinutes: e.nightMinutes ?? null,
        restDayMinutes: e.restDayMinutes ?? null,
        holidayMinutes: e.holidayMinutes ?? null,
        hourlyLeaveMinutes: e.hourlyLeaveMinutes ?? null,
        breakMinutes: e.breakMinutes ?? null,
        hourlyLeavePaid: e.hourlyLeavePaid === true,
        lockedFromAbsence: e.lockedFromAbsence ?? false,
        entryType: e.type,
      };
      if (entryHasCpMinutes(minuteFields)) {
        minBucket.useMinutes = true;
      }
      minBucket.entries.push(minuteFields);

      switch (e.type) {
        case TimesheetEntryType.WORK:
          row.work += 1;
          break;
        case TimesheetEntryType.VACATION:
          row.vacation += 1;
          break;
        case TimesheetEntryType.SICK:
          row.sick += 1;
          break;
        case TimesheetEntryType.BUSINESS_TRIP:
          row.businessTrip += 1;
          break;
        default:
          break;
      }

      const d = e.dayDate.getUTCDate();
      const dayIso = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const wd = await this.calendar.isWorkingDay(dayIso);
      let mx = mixEmp.get(e.employeeId);
      if (!mx) {
        mx = { workBizWorkingDays: 0, vacationCalendarDays: 0 };
        mixEmp.set(e.employeeId, mx);
      }
      switch (e.type) {
        case TimesheetEntryType.WORK:
        case TimesheetEntryType.BUSINESS_TRIP:
          if (wd) mx.workBizWorkingDays += 1;
          break;
        case TimesheetEntryType.VACATION:
          mx.vacationCalendarDays += 1;
          break;
        default:
          break;
      }
    }

    const mixByEmployeeId: Record<
      string,
      {
        normWorkingDays: number;
        workBizWorkingDays: number;
        vacationCalendarDays: number;
      }
    > = {};
    for (const [id, v] of mixEmp) {
      mixByEmployeeId[id] = {
        normWorkingDays,
        workBizWorkingDays: v.workBizWorkingDays,
        vacationCalendarDays: v.vacationCalendarDays,
      };
    }

    const hoursByEmployeeId: Record<
      string,
      { hours: number; night: number; evening: number; overtime: number }
    > = {};
    for (const [id, v] of hoursEmp) {
      hoursByEmployeeId[id] = {
        hours: Number(v.hours.toFixed(2)),
        night: Number(v.night.toFixed(2)),
        evening: Number(v.evening.toFixed(2)),
        overtime: Number(v.overtime.toFixed(2)),
      };
    }

    const minutesByEmployeeId: Record<
      string,
      {
        useMinutes: boolean;
        night: Decimal;
        overtime: Decimal;
        holiday: Decimal;
        rest: Decimal;
        unpaid: Decimal;
      }
    > = {};
    for (const [id, v] of minutesEmp) {
      const agg = aggregateMinuteHours(v.entries);
      minutesByEmployeeId[id] = {
        useMinutes: v.useMinutes,
        night: agg.night,
        overtime: agg.overtime,
        holiday: agg.holiday,
        rest: agg.rest,
        unpaid: agg.unpaid,
      };
    }

    return {
      year: ts.year,
      month: ts.month,
      normWorkingDays,
      byEmployeeId: Object.fromEntries(byEmp),
      mixByEmployeeId,
      hoursByEmployeeId,
      minutesByEmployeeId,
    };
  }

  /** Ingest satellite PinClockEvent batch into monthly timesheet entries. */
  async ingestStaffClockBatch(
    organizationId: string,
    events: Array<{ staffCode: string; eventType: string; clockedAt: string }>,
  ): Promise<{ processed: number; skipped: number }> {
    let processed = 0;
    let skipped = 0;
    for (const ev of events) {
      const staffPrefix = ev.staffCode.trim().toLowerCase();
      const rows = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id::text AS id FROM employees
        WHERE organization_id = ${organizationId}::uuid
          AND lower(id::text) LIKE ${`${staffPrefix}%`}
        LIMIT 1
      `;
      const employee = rows[0];
      if (!employee) {
        skipped++;
        continue;
      }
      await this.applyClockEvent(organizationId, employee.id, ev);
      processed++;
    }
    return { processed, skipped };
  }

  private async applyClockEvent(
    organizationId: string,
    employeeId: string,
    ev: { eventType: string; clockedAt: string },
  ) {
    const clocked = new Date(ev.clockedAt);
    const year = clocked.getUTCFullYear();
    const month = clocked.getUTCMonth() + 1;
    const day = clocked.getUTCDate();
    const { timesheet } = await this.getOrCreate(organizationId, year, month);
    const dayDate = dayDateUtc(year, month, day);
    const entryType =
      ev.eventType === "CLOCK_OUT"
        ? TimesheetEntryType.OFF
        : TimesheetEntryType.WORK;
    const hours = ev.eventType === "CLOCK_OUT" ? new Decimal(0) : new Decimal(8);
    await this.prisma.timesheetEntry.upsert({
      where: {
        timesheetId_employeeId_dayDate: {
          timesheetId: timesheet.id,
          employeeId,
          dayDate,
        },
      },
      create: {
        timesheetId: timesheet.id,
        employeeId,
        dayDate,
        type: entryType,
        hours,
      },
      update: {
        type: entryType,
        hours,
      },
    });
  }
}
