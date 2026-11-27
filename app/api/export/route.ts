import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db-pool";
import { exportQueue } from "@/src/db/schema";
import { verifySessionToken, COOKIE_NAME } from "@/lib/auth";
import { isExportArea, isExportCountry } from "@/lib/export-countries";

export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(COOKIE_NAME)?.value;

  if (!sessionToken) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let email: string;
  try {
    const payload = await verifySessionToken(sessionToken);
    email = payload.email;
  } catch {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { country, state, zip, delimiter, enclosure } = body as Record<string, unknown>;

  const countryVal = typeof country === "string" ? country.trim().toUpperCase() : "";
  const stateVal = typeof state === "string" ? state.trim().toUpperCase() : "";
  const zipVal = typeof zip === "string" ? zip.trim().toUpperCase() : "";
  const delimiterVal = typeof delimiter === "string" ? delimiter : ",";
  const enclosureVal = typeof enclosure === "string" ? enclosure : '"';

  const errors: string[] = [];

  // Checked first and separately: it is what the zip below is validated
  // against, and the export is meaningless without it.
  if (!isExportCountry(countryVal)) {
    return NextResponse.json(
      { error: "Country must be US or CA." },
      { status: 422 },
    );
  }

  if (stateVal && !/^([A-Z]{2}|\*\*)$/.test(stateVal)) {
    errors.push("State must be a two-letter abbreviation or **.");
  }
  // A US zip is five digits; Canada is searched on the three-character FSA,
  // which is what haminfo-cli prefix matches. Neither is valid for the other
  // country — it would queue an export that silently returns nothing.
  if (zipVal && !isExportArea(countryVal, zipVal)) {
    errors.push(
      countryVal === "CA"
        ? "Enter a three character FSA, for example T2W."
        : "Zip must be a 5-digit code.",
    );
  }
  if (stateVal && zipVal) {
    errors.push("Specify either State or Zip, not both.");
  }
  if (!stateVal && !zipVal) {
    errors.push("Either State or Zip is required.");
  }
  if (!delimiterVal || delimiterVal.length !== 1) {
    errors.push("Delimiter must be a single character.");
  }
  if (!enclosureVal || enclosureVal.length !== 1) {
    errors.push("Enclosure must be a single character.");
  }

  if (errors.length > 0) {
    return NextResponse.json({ error: errors.join(" ") }, { status: 422 });
  }

  await db.insert(exportQueue).values({
    email,
    countryCode: countryVal,
    state: stateVal || null,
    zip: zipVal || null,
    delimiter: delimiterVal,
    enclosure: enclosureVal,
  });

  return NextResponse.json({ ok: true });
}
