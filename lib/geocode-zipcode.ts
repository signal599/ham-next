import { LatLng } from "./map-types";
import { db } from "@/lib/db-pool";
import { zipcodes } from "@/src/db/schema";
import { eq } from "drizzle-orm";
import logger from "@/lib/logger";
import { caFsa, isCaPostalCode, isUsZip } from "@/lib/utils";

type ZipcodeRow = {
  lat: string | null;
  lng: string | null;
  responseCode: number | null;
};

export async function GeocodeZipcode(rawZipcode: string): Promise<LatLng> {
  const zipcode = rawZipcode.trim().toUpperCase();

  if (isUsZip(zipcode)) {
    return await geocodeUsZip(zipcode);
  }

  if (isCaPostalCode(zipcode)) {
    return await geocodeCaPostalCode(zipcode);
  }

  throw new Error(
    `for-user: ${rawZipcode} is not a valid zip or postal code`,
  );
}

async function geocodeUsZip(zipcode: string): Promise<LatLng> {
  const row = await getZipcodeRow(zipcode);

  // The zipcodes table is the authoritative list of valid US zipcodes. A zip
  // that isn't in the table is not one we recognize — don't geocode it (that
  // would let bots burn through the Geocodio allowance on garbage input).
  if (!row) {
    throw new Error(`for-user: ${zipcode} is not a valid zipcode`);
  }

  // Already geocoded successfully.
  if (row.responseCode === 200 && row.lat !== null && row.lng !== null) {
    return { lat: parseFloat(row.lat), lng: parseFloat(row.lng) };
  }

  // 422 = Geocodio processed the request but found no match. It's good enough
  // that we trust it and treat the zip as invalid rather than retrying.
  if (row.responseCode === 422) {
    throw new Error(`for-user: ${zipcode} is not a valid zipcode`);
  }

  // response_code is null (never attempted) or a transient failure such as 403
  // (daily allowance exhausted) or a network/technical error — worth retrying.
  const { status, location } = await geocodeWithGeocodio(zipcode, "US");

  await updateZipcode(zipcode, status, location);

  if (status !== 200 || !location) {
    throw new Error(
      `for-user: We are unable to geocode ${zipcode} at this time.`,
    );
  }

  return location;
}

// Canada gets the same treatment as a zip, keyed on the FSA — the first three
// characters of the postal code, which is the Canadian unit closest in size to
// a zip. Only the FSA is ever sent to Geocodio or cached: there are around
// 1,650 real ones, so the cache fills up and stays filled, where the full
// postal code would put 18 million possible values in front of the Geocodio
// allowance. An FSA is three characters, so it fits zipcodes.zipcode as it is,
// and it can never collide with a zip, which is five digits.
//
// This is also why an FSA on its own is accepted as a search: the rest of the
// postal code makes no difference to where the map ends up.
async function geocodeCaPostalCode(postalCode: string): Promise<LatLng> {
  const fsa = caFsa(postalCode);
  const row = await getZipcodeRow(fsa);

  // There is no authoritative list of FSAs behind this table the way there is
  // for zips, so a row that isn't there means "not looked up yet" rather than
  // "not a real place", and the lookup goes ahead. What keeps junk away from
  // Geocodio here is the postal code shape checked in GeocodeZipcode.
  if (row) {
    if (row.responseCode === 200 && row.lat !== null && row.lng !== null) {
      return { lat: parseFloat(row.lat), lng: parseFloat(row.lng) };
    }

    if (row.responseCode === 422) {
      throw new Error(`for-user: ${fsa} is not a postal code area we recognize`);
    }
  }

  const { status, location } = await geocodeWithGeocodio(fsa, "CA");

  await upsertZipcode(fsa, status, location);

  // 422 is Geocodio saying it processed the request and found nothing, which
  // for a well-formed FSA means it isn't one that exists.
  if (status === 422) {
    throw new Error(`for-user: ${fsa} is not a postal code area we recognize`);
  }

  if (status !== 200 || !location) {
    throw new Error(
      `for-user: We are unable to geocode ${postalCode} at this time.`,
    );
  }

  return location;
}

// Reads the row for this zip. A DB failure is a system problem, not a signal
// that the zip is invalid, so surface it as a generic error rather than
// returning null (which would tell the user the zip doesn't exist).
async function getZipcodeRow(zipcode: string): Promise<ZipcodeRow | null> {
  try {
    const [row] = await db
      .select({
        lat: zipcodes.lat,
        lng: zipcodes.lng,
        responseCode: zipcodes.responseCode,
      })
      .from(zipcodes)
      .where(eq(zipcodes.zipcode, zipcode));

    return row ?? null;
  } catch (err) {
    logger.error("zipcode table read failed", {
      event: "zipcode_table_read_error",
      zipcode,
      error: err instanceof Error ? err.message : String(err),
    });
    throw new Error(`zipcode table read failed for ${zipcode}`);
  }
}

// The full endpoint URL, API version included, so the version can be changed
// from the environment without a deploy — and so nothing here assumes the
// /vN/geocode shape. haminfo-cli reads the same variable and must agree with
// it, since both geocode against the one account.
//
// Read at call time rather than at module load, so a missing value fails with
// a clear message instead of requesting "undefined". The throw lands in the
// map-query route's catch, which logs it as an unexpected error — right for a
// configuration fault, and distinct from the "for-user:" messages.
function geocodioUrl(): string {
  const url = process.env.GEOCODIO_URL;

  if (!url) {
    throw new Error("GEOCODIO_URL is not set");
  }

  return url;
}

async function geocodeWithGeocodio(
  zipcode: string,
  country: "US" | "CA",
): Promise<{ status: number; location: LatLng | null }> {
  const url = geocodioUrl();

  const params = new URLSearchParams({
    postal_code: zipcode,
    country,
    api_key: process.env.GEOCODIO_API_KEY!,
  });

  const response = await fetch(`${url}?${params}`);

  if (response.status !== 200) {
    return { status: response.status, location: null };
  }

  const data = await response.json();
  const location = data?.results?.[0]?.location;

  if (
    !location ||
    typeof location.lat !== "number" ||
    typeof location.lng !== "number"
  ) {
    return { status: response.status, location: null };
  }

  return { status: response.status, location: { lat: location.lat, lng: location.lng } };
}

// Best-effort write: the geocode result is still returned even if we can't
// persist it. The row always exists (we only reach here after finding it), so
// this only ever updates. lat/lng are left untouched when we didn't get a
// location, so an existing value survives a transient failure.
//
// Only 200 and 422 are recorded — a definitive success or "no such zip". Any
// other code (403 rate limit, network/technical error) leaves response_code as
// it was so the zip is retried later. This keeps response_code to null/200/422,
// matching haminfo-cli's zip-geocode.ts.
async function updateZipcode(
  zipcode: string,
  status: number,
  location: LatLng | null,
): Promise<void> {
  if (status !== 200 && status !== 422) {
    return;
  }

  const set = location
    ? {
        responseCode: status,
        lat: location.lat.toString(),
        lng: location.lng.toString(),
      }
    : { responseCode: status };

  try {
    await db.update(zipcodes).set(set).where(eq(zipcodes.zipcode, zipcode));
  } catch (err) {
    logger.error("zipcode table write failed", {
      event: "zipcode_table_write_error",
      zipcode,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

// The Canadian equivalent of updateZipcode. It has to insert as well as
// update, because nothing pre-populates this table with FSAs — the first
// search for one is what puts it there. Same best-effort handling and same
// restriction to the two definitive response codes as the US side.
async function upsertZipcode(
  fsa: string,
  status: number,
  location: LatLng | null,
): Promise<void> {
  if (status !== 200 && status !== 422) {
    return;
  }

  const set = location
    ? {
        responseCode: status,
        lat: location.lat.toString(),
        lng: location.lng.toString(),
      }
    : { responseCode: status };

  try {
    await db
      .insert(zipcodes)
      .values({ zipcode: fsa, ...set })
      .onDuplicateKeyUpdate({ set });
  } catch (err) {
    logger.error("zipcode table write failed", {
      event: "zipcode_table_write_error",
      zipcode: fsa,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
