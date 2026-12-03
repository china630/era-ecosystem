import { prisma } from "@/lib/prisma";
import { bakuDayBounds } from "@/lib/baku-day";
import { formatIcdLabel, normalizeIcdLocale } from "@/domain/icd/icd-catalog";

export async function listDiagnosisReport(input: {
  fromYmd: string;
  toYmd: string;
  source?: "episode" | "visit" | "admission" | "all";
  chapter?: string;
  locale?: string;
}) {
  const locale = normalizeIcdLocale(input.locale);
  const { start: from } = bakuDayBounds(input.fromYmd);
  const { end: to } = bakuDayBounds(input.toYmd);
  const chapter = input.chapter?.trim() || undefined;
  const source = input.source ?? "all";

  const icdFilter = chapter ? { chapterCode: chapter } : undefined;

  const [episodes, visits, admissions] = await Promise.all([
    source === "all" || source === "episode"
      ? prisma.clinicalDiagnosis.findMany({
          where: {
            recordedAt: { gte: from, lt: to },
            ...(icdFilter ? { icdCode: icdFilter } : {}),
          },
          include: {
            icdCode: true,
            recordedByPractitioner: { select: { fullName: true, code: true } },
          },
        })
      : Promise.resolve([]),
    source === "all" || source === "visit"
      ? prisma.visitDiagnosis.findMany({
          where: {
            recordedAt: { gte: from, lt: to },
            ...(icdFilter ? { icdCode: icdFilter } : {}),
          },
          include: {
            icdCode: true,
            visit: { include: { practitioner: { select: { fullName: true } } } },
          },
        })
      : Promise.resolve([]),
    source === "all" || source === "admission"
      ? prisma.admissionDiagnosis.findMany({
          where: {
            recordedAt: { gte: from, lt: to },
            ...(icdFilter ? { icdCode: icdFilter } : {}),
          },
          include: { icdCode: true },
        })
      : Promise.resolve([]),
  ]);

  type Agg = {
    code: string;
    chapterCode: string;
    title: string;
    episode: number;
    visit: number;
    admission: number;
    practitioners: Set<string>;
  };
  const map = new Map<string, Agg>();

  function bump(
    code: string,
    chapterCode: string,
    title: string,
    bucket: "episode" | "visit" | "admission",
    practitioner?: string | null,
  ) {
    const cur = map.get(code) ?? {
      code,
      chapterCode,
      title,
      episode: 0,
      visit: 0,
      admission: 0,
      practitioners: new Set<string>(),
    };
    cur[bucket] += 1;
    if (practitioner) cur.practitioners.add(practitioner);
    map.set(code, cur);
  }

  for (const d of episodes) {
    const author =
      d.recordedByPractitioner?.fullName?.trim() ||
      d.recordedByPractitioner?.code ||
      null;
    bump(
      d.icdCode.code,
      d.icdCode.chapterCode,
      formatIcdLabel(d.icdCode, locale),
      "episode",
      author,
    );
  }
  for (const d of visits) {
    bump(
      d.icdCode.code,
      d.icdCode.chapterCode,
      formatIcdLabel(d.icdCode, locale),
      "visit",
      d.visit.practitioner.fullName,
    );
  }
  for (const d of admissions) {
    bump(
      d.icdCode.code,
      d.icdCode.chapterCode,
      formatIcdLabel(d.icdCode, locale),
      "admission",
    );
  }

  const items = [...map.values()]
    .map((r) => ({
      code: r.code,
      chapterCode: r.chapterCode,
      title: r.title,
      episode: r.episode,
      visit: r.visit,
      admission: r.admission,
      total: r.episode + r.visit + r.admission,
      practitioners: [...r.practitioners].sort(),
    }))
    .sort((a, b) => b.total - a.total || a.code.localeCompare(b.code));

  return {
    from: input.fromYmd,
    to: input.toYmd,
    source,
    items,
  };
}

/** Pivot: one row per doctor × ICD code. */
export async function listDiagnosisReportByDoctor(input: {
  fromYmd: string;
  toYmd: string;
  source?: "episode" | "visit" | "admission" | "all";
  chapter?: string;
  locale?: string;
  doctorId?: string;
}) {
  const locale = normalizeIcdLocale(input.locale);
  const { start: from } = bakuDayBounds(input.fromYmd);
  const { end: to } = bakuDayBounds(input.toYmd);
  const chapter = input.chapter?.trim() || undefined;
  const source = input.source ?? "all";
  const doctorFilter = input.doctorId?.trim() || undefined;
  const icdFilter = chapter ? { chapterCode: chapter } : undefined;

  const [episodes, visits, admissions] = await Promise.all([
    source === "all" || source === "episode"
      ? prisma.clinicalDiagnosis.findMany({
          where: {
            recordedAt: { gte: from, lt: to },
            ...(icdFilter ? { icdCode: icdFilter } : {}),
            ...(doctorFilter ? { recordedByPractitionerId: doctorFilter } : {}),
          },
          include: {
            icdCode: true,
            recordedByPractitioner: { select: { id: true, fullName: true, code: true } },
          },
        })
      : Promise.resolve([]),
    source === "all" || source === "visit"
      ? prisma.visitDiagnosis.findMany({
          where: {
            recordedAt: { gte: from, lt: to },
            ...(icdFilter ? { icdCode: icdFilter } : {}),
            ...(doctorFilter ? { visit: { practitionerId: doctorFilter } } : {}),
          },
          include: {
            icdCode: true,
            visit: {
              include: {
                practitioner: { select: { id: true, fullName: true, code: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
    source === "all" || source === "admission"
      ? // Admission diagnoses have no doctor author in schema — skip unless source=all with empty doctor bucket only when no filter
        doctorFilter
        ? Promise.resolve([])
        : prisma.admissionDiagnosis.findMany({
            where: {
              recordedAt: { gte: from, lt: to },
              ...(icdFilter ? { icdCode: icdFilter } : {}),
            },
            include: { icdCode: true },
          })
      : Promise.resolve([]),
  ]);

  type Agg = {
    doctorId: string;
    doctorName: string;
    code: string;
    chapterCode: string;
    title: string;
    episode: number;
    visit: number;
    admission: number;
  };
  const map = new Map<string, Agg>();

  function bump(
    doctorId: string,
    doctorName: string,
    code: string,
    chapterCode: string,
    title: string,
    bucket: "episode" | "visit" | "admission",
  ) {
    const key = `${doctorId}::${code}`;
    const cur = map.get(key) ?? {
      doctorId,
      doctorName,
      code,
      chapterCode,
      title,
      episode: 0,
      visit: 0,
      admission: 0,
    };
    cur[bucket] += 1;
    map.set(key, cur);
  }

  for (const d of episodes) {
    const doctorId = d.recordedByPractitionerId ?? "";
    const doctorName =
      d.recordedByPractitioner?.fullName?.trim() ||
      d.recordedByPractitioner?.code ||
      "—";
    bump(
      doctorId,
      doctorName,
      d.icdCode.code,
      d.icdCode.chapterCode,
      formatIcdLabel(d.icdCode, locale),
      "episode",
    );
  }
  for (const d of visits) {
    const p = d.visit.practitioner;
    bump(
      p.id,
      p.fullName?.trim() || p.code || "—",
      d.icdCode.code,
      d.icdCode.chapterCode,
      formatIcdLabel(d.icdCode, locale),
      "visit",
    );
  }
  for (const d of admissions) {
    bump(
      "",
      "—",
      d.icdCode.code,
      d.icdCode.chapterCode,
      formatIcdLabel(d.icdCode, locale),
      "admission",
    );
  }

  const items = [...map.values()]
    .map((r) => ({
      doctor: { id: r.doctorId || null, name: r.doctorName },
      code: r.code,
      chapterCode: r.chapterCode,
      title: r.title,
      episode: r.episode,
      visit: r.visit,
      admission: r.admission,
      total: r.episode + r.visit + r.admission,
    }))
    .sort(
      (a, b) =>
        a.doctor.name.localeCompare(b.doctor.name) ||
        b.total - a.total ||
        a.code.localeCompare(b.code),
    );

  return {
    from: input.fromYmd,
    to: input.toYmd,
    source,
    items,
  };
}
