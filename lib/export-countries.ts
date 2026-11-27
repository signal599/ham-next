// The export is of one country, chosen on the form and written to
// export_queue.country_code, which haminfo-cli re-checks with
// assertCountryCode before building the query. Both the form and the API route
// validate against this list, so the two cannot drift apart.
export const EXPORT_COUNTRIES = [
  { code: "US", label: "United States" },
  { code: "CA", label: "Canada" },
] as const;

export type ExportCountry = (typeof EXPORT_COUNTRIES)[number]["code"];

export function isExportCountry(value: string): value is ExportCountry {
  return EXPORT_COUNTRIES.some((country) => country.code === value);
}

// A US ZIP is five digits. Canada is searched on the FSA alone — the first
// three characters of the postal code — which is what haminfo-cli prefix
// matches against the stored seven-character value, so the full code is never
// submitted. Same rule as the map search, and the reason export_queue.zip
// stays varchar(5).
const US_ZIP_RE = /^\d{5}$/;
const CA_FSA_RE = /^[ABCEGHJKLMNPRSTVXY]\d[ABCEGHJKLMNPRSTVWXYZ]$/;

export function isExportArea(country: ExportCountry, value: string): boolean {
  const area = value.trim().toUpperCase();

  return country === "CA" ? CA_FSA_RE.test(area) : US_ZIP_RE.test(area);
}

// How long the field lets the value get, which differs by country.
export function exportAreaMaxLength(country: ExportCountry | ""): number {
  return country === "CA" ? 3 : 5;
}
