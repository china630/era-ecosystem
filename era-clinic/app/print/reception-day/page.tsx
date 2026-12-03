import { PrintShell } from "@/components/print/PrintShell";
import {
  buildNurseDayPrint,
  buildNurseDayStaffBundle,
  type NurseDayPrintDocument,
} from "@/domain/print/print-nurse-day.service";
import { parsePractitionerIdsParam } from "@/domain/reception/nurse-sheets-day.service";
import { printLabel } from "@/domain/print/print-labels";
import { normalizePrintLang } from "@/domain/print/print-types";
import { enterPrintSession } from "@/domain/print/print-session";
import { printDateFromYmd } from "@/domain/print/print-procedures.service";
import { todayBakuYmd } from "@/lib/baku-day";

type Props = {
  searchParams: Promise<{
    lang?: string;
    autoprint?: string;
    date?: string;
    slice?: string;
    practitionerId?: string;
    procedureCode?: string;
    bundle?: string;
    ids?: string | string[];
    includeUnassigned?: string;
  }>;
};

function SheetTable({
  lang,
  doc,
  sliceLabel,
}: {
  lang: ReturnType<typeof normalizePrintLang>;
  doc: NurseDayPrintDocument;
  sliceLabel?: string;
}) {
  return (
    <section className="nurse-sheet">
      <p className="mb-3 text-[12px]">
        <strong>{printLabel(lang, "date")}:</strong> {doc.titleDate}
        {" · "}
        <strong>{printLabel(lang, "staff")}:</strong> {sliceLabel ?? doc.staffName}
        {doc.homeCabinName ? (
          <>
            {" · "}
            <strong>{printLabel(lang, "homeCabin")}:</strong> {doc.homeCabinName}
          </>
        ) : null}
      </p>
      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr className="border-b border-black">
            <th className="p-1 text-left">{printLabel(lang, "no")}</th>
            <th className="whitespace-nowrap p-1 text-left">{printLabel(lang, "time")}</th>
            <th className="p-1 text-left">{printLabel(lang, "procedureName")}</th>
            <th className="p-1 text-left">{printLabel(lang, "patient")}</th>
            <th className="whitespace-nowrap p-1 text-left">{printLabel(lang, "hotelRoom")}</th>
            <th className="p-1 w-[34%] text-left">{printLabel(lang, "note")}</th>
          </tr>
        </thead>
        <tbody>
          {doc.rows.map((row) => (
            <tr key={`${doc.staffName}-${row.no}`} className="border-b border-black/30 align-top">
              <td className="p-1">{row.no}</td>
              <td className="whitespace-nowrap p-1">{row.time}</td>
              <td className="p-1">{row.name}</td>
              <td className="p-1">{row.patient}</td>
              <td className="whitespace-nowrap p-1">{row.room}</td>
              <td className="p-1">
                {row.zones ? <div>{row.zones}</div> : null}
                {row.settings ? <div className="mt-0.5">{row.settings}</div> : null}
                {row.note ? <div className="mt-0.5">{row.note}</div> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default async function PrintReceptionDayPage({ searchParams }: Props) {
  await enterPrintSession();
  const sp = await searchParams;
  const lang = normalizePrintLang(sp.lang);
  const date = sp.date?.trim() || todayBakuYmd();

  if (sp.bundle === "staff") {
    const practitionerIds = parsePractitionerIdsParam(sp.ids);
    const docs = await buildNurseDayStaffBundle({
      lang,
      date,
      practitionerIds: practitionerIds.length > 0 ? practitionerIds : null,
      includeUnassigned: sp.includeUnassigned === "1",
    });
    const branding =
      docs[0]?.branding ?? (await buildNurseDayPrint({ lang, date, empty: true })).branding;
    return (
      <PrintShell
        lang={lang}
        branding={branding}
        title={printLabel(lang, "nurseDay")}
        autoPrint={sp.autoprint === "1"}
      >
        {docs.length === 0 ? (
          <p className="text-[12px]">
            {printLabel(lang, "date")}: {printDateFromYmd(date)}
          </p>
        ) : (
          docs.map((doc, index) => (
            <div key={`${doc.staffName}-${index}`} className={index > 0 ? "break-before-page pt-6" : ""}>
              <SheetTable lang={lang} doc={doc} />
            </div>
          ))
        )}
        <style>{`@media print { .break-before-page { break-before: page; padding-top: 0 !important; } }`}</style>
      </PrintShell>
    );
  }

  const slice = sp.slice === "STAFF" || sp.slice === "PROCEDURE" ? sp.slice : "ALL";
  const missingSlice =
    (slice === "STAFF" && !sp.practitionerId?.trim()) ||
    (slice === "PROCEDURE" && !sp.procedureCode?.trim());
  const doc = await buildNurseDayPrint({
    lang,
    date,
    empty: missingSlice,
    practitionerId: slice === "STAFF" ? sp.practitionerId : null,
    procedureCode: slice === "PROCEDURE" ? sp.procedureCode : null,
  });
  const sliceLabel =
    slice === "STAFF"
      ? doc.staffName
      : slice === "PROCEDURE"
        ? sp.procedureCode?.trim() || printLabel(lang, "procedureName")
        : printLabel(lang, "allStaff");

  return (
    <PrintShell
      lang={lang}
      branding={doc.branding}
      title={printLabel(lang, "nurseDay")}
      autoPrint={sp.autoprint === "1"}
    >
      <SheetTable lang={lang} doc={doc} sliceLabel={sliceLabel} />
    </PrintShell>
  );
}
