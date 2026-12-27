"use client";

import { useId, useState } from "react";
import { SearchQuery } from "@/lib/map-types";
import AddressAutocomplete from "./AddressAutocomplete";
import {
  formatGridSquare,
  isCaPostalCode,
  isUsZip,
  normalizePostalCode,
} from "@/lib/utils";

type TextInputType = "callsign" | "gridsquare" | "zipcode";
type InputType = TextInputType | "address";

interface Props {
  initialQuery: SearchQuery | null;
  onSearch: (query: SearchQuery) => void;
  // Whether to offer the street address search, which is the one search type
  // with a per-request cost (Google Places Autocomplete). Set from the
  // ENABLE_ADDRESS_SEARCH environment variable on the server and passed down
  // — see lib/features.ts.
  enableAddressSearch?: boolean;
}

const INPUT_TYPES: { value: InputType; label: string }[] = [
  { value: "callsign", label: "Callsign" },
  { value: "gridsquare", label: "Gridsquare" },
  { value: "zipcode", label: "Zip / Postal code" },
];

const ADDRESS_INPUT_TYPE: { value: InputType; label: string } = {
  value: "address",
  label: "Street address",
};

// Browser geolocation is accurate to a few metres, which is far more than a
// map of the surrounding area needs. The point it produces goes straight into
// the URL, which people paste to each other, so it is rounded first: three
// decimal places is around 110m, close enough to centre the map on the right
// neighbourhood without publishing where someone actually is.
const LOCATION_PRECISION = 3;

const GEOLOCATION_OPTIONS: PositionOptions = {
  // A high accuracy fix is slower and can wake the GPS, which is wasted effort
  // when the answer is rounded to ~110m anyway.
  enableHighAccuracy: false,
  timeout: 10_000,
  // A fix from the last few minutes is fine — nobody has moved far enough to
  // change the map — and it comes back instantly.
  maximumAge: 300_000,
};

function roundTo(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

// Every one of these ends by pointing at a search that does work, since the
// user came here to find something and the map can't help with "no".
function geolocationErrorMessage(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return "Location access was blocked. Search by zip or postal code instead, or allow location for this site and try again.";
    case err.POSITION_UNAVAILABLE:
      return "Your location isn't available right now. Try a zip or postal code instead.";
    case err.TIMEOUT:
      return "Locating you took too long. Please try again, or search by zip or postal code.";
    default:
      return "Couldn't get your location. Try a zip or postal code instead.";
  }
}

// Names the text input for screen readers, and doubles as its placeholder. A
// placeholder alone is not a label: it disappears once the user types.
const INPUT_LABELS: Record<TextInputType, string> = {
  callsign: "Enter a callsign",
  gridsquare: "Enter a six character grid subsquare",
  zipcode: "Enter a zip or postal code",
};

function initialInputType(
  query: SearchQuery | null,
  enableAddressSearch: boolean,
): InputType {
  if (!query) return "callsign";
  // A /map/point/... URL still centers the map with address search turned off.
  // There is just no address input to select, so the form falls back to the
  // default rather than showing a search type that isn't offered.
  if (query.type === "point") {
    return enableAddressSearch ? "address" : "callsign";
  }
  return query.type;
}

// One entry per text input type, so a value typed for one type is kept while
// the user switches to another. point/address is not restored or retained.
function initialInputValues(
  query: SearchQuery | null,
): Record<TextInputType, string> {
  const values: Record<TextInputType, string> = {
    callsign: "",
    gridsquare: "",
    zipcode: "",
  };

  if (
    query &&
    (query.type === "callsign" ||
      query.type === "gridsquare" ||
      query.type === "zipcode")
  ) {
    values[query.type] = query.value;
  }

  return values;
}

export default function SearchForm({
  initialQuery,
  onSearch,
  enableAddressSearch = false,
}: Props) {
  const inputTypes = enableAddressSearch
    ? [...INPUT_TYPES, ADDRESS_INPUT_TYPE]
    : INPUT_TYPES;

  const [inputType, setInputType] = useState<InputType>(
    initialInputType(initialQuery, enableAddressSearch),
  );
  const [inputValues, setInputValues] = useState(
    initialInputValues(initialQuery),
  );
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const inputId = useId();
  const errorId = useId();

  const inputValue = inputType === "address" ? "" : inputValues[inputType];

  function handleInputChange(value: string) {
    if (inputType === "address") return;

    switch (inputType) {
      case "callsign":
        value = value
          .substring(0, 10)
          .toUpperCase()
          .replace(/[^0-9A-Z]/g, "");
        break;

      case "gridsquare":
        value = value
          .substring(0, 6)
          .toUpperCase()
          .replace(/[^0-9A-Z]/g, "");

        if (value.length > 4) {
          value = formatGridSquare(value)
        }
        break;

      case "zipcode":
        value = value.toUpperCase().replace(/[^0-9A-Z]/g, "");

        // A zip starts with a digit and a Canadian postal code with a letter,
        // so the first character typed decides which is being entered. The
        // postal code's space is put in as it goes, since that is the correct
        // form and the one the search is submitted with.
        if (/^\d/.test(value)) {
          value = value.substring(0, 5);
        } else {
          value = value.substring(0, 6);

          if (value.length > 3) {
            value = `${value.substring(0, 3)} ${value.substring(3)}`;
          }
        }
        break;
    }

    setInputValues((prev) => ({ ...prev, [inputType]: value }));
  }

  function handleNearMe() {
    setError(null);

    // Geolocation also needs a secure context, so this covers plain http as
    // well as a browser without the API at all.
    if (!navigator.geolocation) {
      setError(
        "This browser can't share your location. Try a zip or postal code instead.",
      );
      return;
    }

    setLocating(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        // Cleared before the search, which navigates and remounts this form.
        setLocating(false);

        onSearch({
          type: "point",
          lat: roundTo(position.coords.latitude, LOCATION_PRECISION),
          lng: roundTo(position.coords.longitude, LOCATION_PRECISION),
        });
      },
      (err) => {
        setLocating(false);
        setError(geolocationErrorMessage(err));
      },
      GEOLOCATION_OPTIONS,
    );
  }

  function handleTypeChange(type: InputType) {
    setInputType(type);
    setError(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const value = inputValue.trim();

    if (inputType === "address") {
      // Address is handled on suggestion select, not on submit
      setError("Please select an address from the suggestions.");
      return;
    }

    if (!value) {
      setError("Please enter a value.");
      return;
    }

    if (inputType === "callsign") {
      if (!/^[a-zA-Z0-9]{3,7}$/.test(value)) {
        setError("Enter a valid callsign.");
        return;
      }
      onSearch({ type: "callsign", value: value.toUpperCase() });
      return;
    }

    if (inputType === "gridsquare") {
      if (!/^[a-rA-R]{2}[0-9]{2}([a-xA-X]{2})?$/.test(value)) {
        setError("Enter a valid gridsquare.");
        return;
      }
      onSearch({ type: "gridsquare", value: value.toLowerCase() });
      return;
    }

    if (inputType === "zipcode") {
      if (!isUsZip(value) && !isCaPostalCode(value)) {
        setError("Enter a valid 5-digit zip code or Canadian postal code.");
        return;
      }
      // Submitted in its canonical form, so the URL and anything downstream
      // carry the postal code with its space.
      onSearch({ type: "zipcode", value: normalizePostalCode(value) });
      return;
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="relative flex flex-col gap-4 bg-white w-full max-w-md"
    >
      {/* Positioned so it shares a line with the legend, which can't be laid
          out alongside a sibling. */}
      <p className="absolute top-0 right-0 text-sm text-gray-500">
        USA and Canada
      </p>

      {/* Input type selector */}
      <fieldset>
        <legend className="text-sm font-medium text-gray-700 mb-2">
          Search by
        </legend>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {inputTypes.map(({ value, label }) => (
            <label
              key={value}
              className="flex items-center gap-1.5 py-2 cursor-pointer text-sm"
            >
              <input
                type="radio"
                name="inputType"
                value={value}
                checked={inputType === value}
                onChange={() => handleTypeChange(value)}
                className="w-4 h-4 accent-blue-600"
              />
              {label}
            </label>
          ))}

          {/* Not a fifth radio: the others choose what the text box means and
              then wait for a value, while this one is the whole search. */}
          <button
            type="button"
            onClick={handleNearMe}
            disabled={locating}
            className="flex items-center gap-1 py-2 text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline disabled:text-gray-400 disabled:no-underline disabled:cursor-default cursor-pointer"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="w-4 h-4"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 21s7-5.6 7-11a7 7 0 10-14 0c0 5.4 7 11 7 11z"
              />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
            {locating ? "Locating\u2026" : "Near me"}
          </button>
        </div>
      </fieldset>

      {/* Text inputs for callsign / gridsquare / zipcode */}
      {inputType !== "address" && (
        <div className="flex gap-2">
          <label htmlFor={inputId} className="sr-only">
            {INPUT_LABELS[inputType]}
          </label>
          <input
            id={inputId}
            type="text"
            value={inputValue}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder={INPUT_LABELS[inputType]}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="flex-1 min-w-0 border border-gray-300 rounded px-3 py-2.5 sm:py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            inputMode="text"
            autoCapitalize={
              inputType === "callsign" || inputType === "zipcode"
                ? "characters"
                : "off"
            }
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <button
            type="submit"
            className="bg-blue-600 hover:bg-blue-700 text-white text-base sm:text-sm font-medium px-5 sm:px-4 py-2.5 sm:py-2 rounded transition-colors"
          >
            Go
          </button>
        </div>
      )}

      {/* Address autocomplete input */}
      {inputType === "address" && enableAddressSearch && (
        <AddressAutocomplete
          onPlaceSelect={(lat, lng) => onSearch({ type: "point", lat, lng })}
        />
      )}

      {/* Error message */}
      {error && (
        <p id={errorId} role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </form>
  );
}
