"use client";

import { useId, useState } from "react";
import { SearchQuery } from "@/lib/map-types";
import AddressAutocomplete from "./AddressAutocomplete";
import { formatGridSquare } from "@/lib/utils";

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
  { value: "zipcode", label: "Zip code" },
];

const ADDRESS_INPUT_TYPE: { value: InputType; label: string } = {
  value: "address",
  label: "Street address",
};

// Names the text input for screen readers, and doubles as its placeholder. A
// placeholder alone is not a label: it disappears once the user types.
const INPUT_LABELS: Record<TextInputType, string> = {
  callsign: "Enter a callsign",
  gridsquare: "Enter a six character grid subsquare",
  zipcode: "Enter a five digit zip code",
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
        value = value.substring(0, 5).replace(/\D/g, '');
        break;
    }

    setInputValues((prev) => ({ ...prev, [inputType]: value }));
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
      if (!/^\d{5}$/.test(value)) {
        setError("Enter a valid 5-digit zip code.");
        return;
      }
      onSearch({ type: "zipcode", value });
      return;
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-4 bg-white w-full max-w-md"
    >
      {/* Input type selector */}
      <fieldset>
        <legend className="text-sm font-medium text-gray-700 mb-2">
          Search by
        </legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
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
            inputMode={inputType === "zipcode" ? "numeric" : "text"}
            autoCapitalize={inputType === "callsign" ? "characters" : "off"}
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
