import type { Prisma } from "@prisma/client";

/**
 * Live ops / owner "open work" scope: rows on an OPEN care course,
 * or ambulatory rows with no episode yet.
 *
 * Visit / ProcedureOrder relation name is `clinicalEpisode`.
 * LabOrder relation name is `episode` (same FK column clinicalEpisodeId).
 */

/** Shared by Visit + ProcedureOrder (`clinicalEpisode` relation). */
export const openEpisodeOrNoneWhere = {
  OR: [
    { clinicalEpisodeId: null },
    { clinicalEpisode: { is: { status: "OPEN" as const } } },
  ],
};

/** LabOrder uses relation `episode`, not `clinicalEpisode`. */
export const openLabEpisodeOrNoneWhere: Prisma.LabOrderWhereInput = {
  OR: [
    { clinicalEpisodeId: null },
    { episode: { is: { status: "OPEN" } } },
  ],
};
