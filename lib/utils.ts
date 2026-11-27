import { Address, LatLng } from "./map-types";

export function formatGridSquare(code: string): string {
  return `${code.substring(0, 2).toUpperCase()}${code.substring(2, 4)}${code.substring(4).toLowerCase()}`;
}

export function buildAddressKey(address: Address) {
  return [
    address.address1,
    address.address2,
    address.city,
    address.state,
    address.zip,
  ]
    .join("|")
    .toLowerCase();
}

export function addressHasLowerCase(address: Address) {
  return /[a-z]/.test(`${address.address1}${address.city}`);
}

const round = (value: number, decimals: number): number =>
  Math.round(value * 10 ** decimals) / 10 ** decimals;

export const MathLib = {
  round
}

export function roundPoint(point: LatLng): LatLng {
  return {
    lat: MathLib.round(point.lat, 6),
    lng: MathLib.round(point.lng, 6),
  }
}

// A US zip is five digits. A Canadian postal code is A1A 1A1, where the first
// three characters are the FSA (forward sortation area) and the last three the
// local delivery unit. Canada Post never uses D, F, I, O, Q or U in any
// position, and additionally never W or Z in the first, so the two shapes can
// never be confused with each other.
const FSA_FIRST_LETTER = "ABCEGHJKLMNPRSTVXY";
const POSTAL_LETTER = "ABCEGHJKLMNPRSTVWXYZ";

const US_ZIP_RE = /^\d{5}$/;
// The local delivery unit half is optional, because an FSA on its own is a
// search in its own right — it is the part the map is centred on either way,
// and it is what someone who only knows the area would type. Its letter is
// allowed to be any of them: we throw that character away, so there is nothing
// to gain by rejecting a code over it.
const CA_POSTAL_RE = new RegExp(
  `^[${FSA_FIRST_LETTER}]\\d[${POSTAL_LETTER}]( ?\\d[A-Z]\\d)?$`,
);
const FSA_LENGTH = 3;

export function isUsZip(value: string): boolean {
  return US_ZIP_RE.test(value.trim());
}

// True for a full A1A 1A1, with or without the space, and for a bare A1A.
export function isCaPostalCode(value: string): boolean {
  return CA_POSTAL_RE.test(value.trim().toUpperCase());
}

// The canonical form of whatever was typed: a zip unchanged, a full postal
// code upper cased with the space between the two halves, which is how Canada
// Post writes it and how it is stored in the database, and an FSA on its own
// upper cased and left at three characters.
export function normalizePostalCode(value: string): string {
  const cleaned = value.trim().toUpperCase().replace(/\s+/g, "");

  if (CA_POSTAL_RE.test(cleaned) && cleaned.length > FSA_LENGTH) {
    return `${cleaned.substring(0, FSA_LENGTH)} ${cleaned.substring(FSA_LENGTH)}`;
  }

  // Anything else — an FSA on its own, a zip, or something that is neither and
  // is about to be rejected — comes back as it was typed, bar the case.
  return value.trim().toUpperCase();
}

// The first three characters of a Canadian postal code, which is the unit the
// geocoder is asked about — roughly the Canadian equivalent of a zip.
export function caFsa(postalCode: string): string {
  return postalCode.trim().toUpperCase().substring(0, FSA_LENGTH);
}
