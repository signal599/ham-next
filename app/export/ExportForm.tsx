"use client";

import { useState } from "react";
import {
  EXPORT_COUNTRIES,
  ExportCountry,
  exportAreaMaxLength,
  isExportArea,
} from "@/lib/export-countries";

export default function ExportForm() {
  // Starts empty rather than defaulting to US, so the country is a decision
  // the requester makes. Every export is of one country, and with ** meaning
  // the whole of it, a default would be an easy way to request the wrong
  // country's entire dataset.
  const [country, setCountry] = useState<ExportCountry | "">("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");
  const [delimiter, setDelimiter] = useState(",");
  const [enclosure, setEnclosure] = useState('"');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const stateIsWhole = state.trim().toUpperCase() === "**";

  // The zip field means different things in the two countries, so a value
  // typed for one is cleared rather than carried over — a 5-digit zip left in
  // the field would otherwise sit there over the 3-character limit.
  function handleCountryChange(value: string) {
    setCountry(value as ExportCountry | "");
    setZip("");
  }

  function validate(): string | null {
    const s = state.trim().toUpperCase();
    const z = zip.trim();

    if (!country) return "Country is required.";
    if (s && z) return "Specify either State or Zip but not both.";
    if (!s && !z) return "Either State or Zip is required.";
    if (s && !/^([A-Z]{2}|\*\*)$/.test(s)) return "State or province must be a two-letter abbreviation (e.g. NH or AB) or ** for the whole country.";
    if (z && !isExportArea(country, z)) {
      return country === "CA"
        ? "Enter a three character FSA, for example T2W."
        : "Zip must be exactly 5 digits.";
    }
    if (!delimiter || delimiter.length !== 1) return "Delimiter must be a single character.";
    if (!enclosure || enclosure.length !== 1) return "Enclosure must be a single character.";
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country,
          state: state.trim().toUpperCase() || null,
          zip: zip.trim().toUpperCase() || null,
          delimiter,
          enclosure,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Something went wrong. Please try again.");
      } else {
        setSubmitted(true);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <div className="card bg-base-100 shadow-xl">
        <div className="card-body">
          <h2 className="card-title">Request queued</h2>
          <p>
            Your export request has been queued. Check your email in the next
            30 minutes or so for a download link.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="card bg-base-100 shadow-xl">
      <div className="card-body">
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">

          <div className="flex flex-col gap-1">
            <label htmlFor="country" className="text-sm font-medium">Country</label>
            <select
              id="country"
              className="select select-bordered w-56"
              value={country}
              onChange={(e) => handleCountryChange(e.target.value)}
              required
            >
              <option value="">Select a country</option>
              {EXPORT_COUNTRIES.map(({ code, label }) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
            <p className="text-xs text-base-content/70">
              Every export covers one country.
            </p>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="state" className="text-sm font-medium">State / Province</label>
            <input
              id="state"
              type="text"
              className="input input-bordered w-32 uppercase"
              value={state}
              onChange={(e) => setState(e.target.value)}
              maxLength={2}
            />
            {stateIsWhole && (
              <p className="text-warning text-sm">
                ** will export the entire country. Make sure this is intentional.
              </p>
            )}
            <p className="text-xs text-base-content/70">
              Two-letter abbreviation, or <strong>**</strong> to export the whole country.
            </p>
          </div>

          <p className="text-sm font-medium">
            Enter either a state or zip code, but not both.
          </p>

          <div className="flex flex-col gap-1">
            <label htmlFor="zip" className="text-sm font-medium">Zip / Postal Code</label>
            <input
              id="zip"
              type="text"
              className="input input-bordered w-36 uppercase"
              value={zip}
              onChange={(e) => setZip(e.target.value)}
              maxLength={exportAreaMaxLength(country)}
              inputMode={country === "CA" ? "text" : "numeric"}
            />
            <p className="text-xs text-base-content/70">
              Five digit zip or three character FSA code.
            </p>
          </div>

          <div className="divider my-0" />

          <div className="flex flex-col gap-2">
            <div className="flex gap-6">
              <div className="flex flex-col gap-1">
                <label htmlFor="delimiter" className="text-sm font-medium">Delimiter</label>
                <input
                  id="delimiter"
                  type="text"
                  className="input input-bordered w-20"
                  value={delimiter}
                  onChange={(e) => setDelimiter(e.target.value.slice(-1))}
                  maxLength={1}
                  required
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="enclosure" className="text-sm font-medium">Enclosure</label>
                <input
                  id="enclosure"
                  type="text"
                  className="input input-bordered w-20"
                  value={enclosure}
                  onChange={(e) => setEnclosure(e.target.value.slice(-1))}
                  maxLength={1}
                  required
                />
              </div>
            </div>
            <p className="text-xs text-base-content/70">These can usually be left at defaults.</p>
          </div>

          {error && (
            <div role="alert" className="alert alert-error text-sm">
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? (
              <span className="loading loading-spinner loading-sm" />
            ) : (
              "Request export"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
