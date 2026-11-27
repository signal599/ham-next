import { unstable_cache } from "next/cache";
import { sql, gt, isNotNull, notInArray, and } from "drizzle-orm";
import { hamAddress } from "@/src/db/schema";
import { db } from '@/lib/db-pool';
import {
  GEOCODE_STATUS_NOT_FOUND,
  GEOCODE_STATUS_NOT_FOUND_RAW_ADDRESS,
  GEOCODE_STATUS_PENDING,
  GEOCODE_STATUS_SUCCESS,
} from "@/lib/geocode-status";

// Canadian rows are reported separately from US ones. ham_address carries the
// country on every row; anything that isn't Canada is treated as US, so a row
// that predates the column being populated still lands in the US table rather
// than vanishing.
const COUNTRY_CA = "CA";

// Report columns, in display order.
const COLUMN_NEW = 0;
const COLUMN_SUCCESS = 1;
const COLUMN_NOT_FOUND = 2;
const COLUMN_NO_GEOCODE = 3;

export const getStatusData = unstable_cache(
  fetchStatusData,
  ["status-report-by-country"],
  {
    tags: ["status"],
    revalidate: 3600,
  },
);

export const getGeocodeHistory = unstable_cache(
  fetchGeocodeHistory,
  ["geocode-history"],
  {
    tags: ["status"],
    revalidate: 3600,
  },
);

// One row per administrative area, split into the two countries. Each half is
// the same shape the single table used to be: rows of
// [new, successful, notFound, noGeocode, area] plus a totals row.
export type StatusCountry = {
  result: (string | number)[][];
  totals: number[];
};

export type StatusData = {
  us: StatusCountry;
  ca: StatusCountry;
};

async function fetchStatusData(): Promise<StatusData> {
  const rows = await db
    .select({
      country: hamAddress.addressCountryCode,
      state: hamAddress.addressAdministrativeArea,
      status: hamAddress.geocodeStatus,
      noGeocode: hamAddress.noGeocode,
      count: sql<number>`count(*)`,
    })
    .from(hamAddress)
    .where(
      and(
        gt(hamAddress.addressAdministrativeArea, ""),
        notInArray(hamAddress.addressAdministrativeArea, [
          "AA",
          "AE",
          "AP",
          "AS",
          "GU",
        ]),
      ),
    )
    .groupBy(
      hamAddress.addressCountryCode,
      hamAddress.addressAdministrativeArea,
      hamAddress.geocodeStatus,
      hamAddress.noGeocode,
    );

    const accumulators = {
      us: { totals: [0, 0, 0, 0], counts: new Map() },
      ca: { totals: [0, 0, 0, 0], counts: new Map() },
    };

    rows.forEach(row => {
      const column = getColumn(row.status, row.noGeocode);

      // Skip rows with an unknown geocode status.
      if (column === null) {
        return;
      }

      const { totals, counts } =
        row.country === COUNTRY_CA ? accumulators.ca : accumulators.us;

      if (!counts.has(row.state)) {
        counts.set(row.state, [0, 0, 0, 0, row.state]);
      }

      const value = counts.get(row.state);
      // Several status/no_geocode combinations can share a column, so add.
      value[column] += row.count;
      counts.set(row.state, value);
      totals[column] += row.count;
    });

    return {
      us: toStatusCountry(accumulators.us),
      ca: toStatusCountry(accumulators.ca),
    };
}

function toStatusCountry({
  counts,
  totals,
}: {
  counts: Map<string, (string | number)[]>;
  totals: number[];
}): StatusCountry {
  const result = counts.values().toArray().sort((a, b) => {
    if (a[4] < b[4]) {
      return -1;
    }
    else if (a[4] > b[4]) {
      return 1;
    }
    return 0;
  });

  return { result, totals };
}

export type GeocodeHistoryRow = {
  month: string;
  count: number;
};

// The number of addresses geocoded in each month, oldest first. Rows are
// re-geocoded over time, so a row is only counted in the month it was last
// geocoded.
async function fetchGeocodeHistory(): Promise<GeocodeHistoryRow[]> {
  const month = sql<string>`DATE_FORMAT(FROM_UNIXTIME(${hamAddress.geocodeTime}), '%Y-%m')`;

  return await db
    .select({
      month,
      count: sql<number>`count(*)`,
    })
    .from(hamAddress)
    .where(isNotNull(hamAddress.geocodeTime))
    .groupBy(month)
    .orderBy(month);
}

// Success is checked before no_geocode because manually geocoded addresses are
// successful pins on the map even though no_geocode keeps the batch geocoder
// away from them.
function getColumn(status: number | null, noGeocode: number): number | null {
  if (status === GEOCODE_STATUS_SUCCESS) {
    return COLUMN_SUCCESS;
  }

  if (noGeocode) {
    return COLUMN_NO_GEOCODE;
  }

  switch (status) {
    case GEOCODE_STATUS_PENDING:
      return COLUMN_NEW;

    case GEOCODE_STATUS_NOT_FOUND_RAW_ADDRESS:
    case GEOCODE_STATUS_NOT_FOUND:
      return COLUMN_NOT_FOUND;
  }

  return null;
}
