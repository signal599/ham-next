"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import SearchForm from "./SearchForm";
import Spinner from "./Spinner";
import {
  SearchQuery,
  GridSquare,
  Location,
  LocationsResponse,
  LatLng,
} from "@/lib/map-types";
import { queryToPath } from "@/lib/parse-slug";
import { roundPoint } from "@/lib/utils";

// MapLibre is a few hundred KB and touches window as it loads, and most visits
// to a /map/<something> slug never draw a map at all. Fetching it only once one
// is actually asked for keeps it out of the page's own bundle.
const MapView = dynamic(() => import("./MapView"), { ssr: false });

// The box the map fills is sized here rather than inside MapView, so that it
// takes up its space from the moment the results land instead of when
// MapView's chunk turns up. Until it does the page is no taller than the
// window, and the scroll below has nowhere to scroll to.
//
// The height tracks the viewport rather than a width breakpoint: a phone in
// landscape is wide but only ~375px tall, so a width-based rule would give it
// a map taller than the screen. svh keeps it stable as mobile browsers
// collapse and expand their URL bar.
const MAP_BOX = "w-full h-[70svh] min-h-64 max-h-[600px] rounded-lg overflow-hidden";

interface Props {
  initialQuery: SearchQuery | null;
  showExportLink?: boolean;
  // Read from the environment on the server and passed down, since the search
  // form runs in the browser and the flag is not in the client bundle.
  enableAddressSearch?: boolean;
}

// Set when a map has been asked for, so it is brought into view once the
// results land. On a phone the map sits below the fold, and without this a
// search looks like it did nothing. This can't be a ref: submitting navigates
// to a new slug, which remounts MapPage and would reset it.
let pendingScrollToMap = false;

export default function MapPage({
  initialQuery,
  showExportLink,
  enableAddressSearch = false,
}: Props) {
  const router = useRouter();
  const [query, setQuery] = useState<SearchQuery | null>(initialQuery);
  const [center, setCenter] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [locations, setLocations] = useState<Location[]>([]);
  const [gridSquares, setGridSquares] = useState<GridSquare[] | null>(null);
  const [openId, setOpenId] = useState<number | undefined>();
  const [showGridSquares, setShowGridSquares] = useState<boolean>(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Announced to screen readers only. The map itself gives no indication that a
  // search ran or what it found.
  const [status, setStatus] = useState("");

  const mapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!query) return;
    fetchStations(query);
  }, [query]);

  // Arriving on a /map/<slug> link counts as asking for the map just as much as
  // submitting the form does, so it scrolls the same way. Declared above the
  // scroll itself so the flag is set before that first runs.
  useEffect(() => {
    if (initialQuery) pendingScrollToMap = true;
  }, [initialQuery]);

  useEffect(() => {
    if (!pendingScrollToMap || !center) return;
    pendingScrollToMap = false;
    mapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [center]);

  async function fetchStations(q: SearchQuery, center?: LatLng) {
    setLoading(true);
    setError(null);
    // Not on a bounds-driven re-fetch: the user is panning, and announcing
    // every load would talk over them.
    if (!center) setStatus("Loading stations.");

    try {
      const params = buildApiParams(q, center);
      const res = await fetch(`/api/map-query?${params}`);

      if (!res.ok) {
        throw new Error((await res.json()).error);
      }

      const data: LocationsResponse = await res.json();

      // Only update center on the initial query fetch, not on bounds-driven
      // re-fetches — we don't want the map to jump when the user pans
      if (!center) {
        setCenter(data.center);
        setOpenId(data.activeLocationId);
      }

      setLocations(data.locations);
      setGridSquares(data.gridsquares);
      setStatus(
        data.locations.length === 1
          ? "1 location on the map."
          : `${data.locations.length} locations on the map.`,
      );
    } catch (e) {
      pendingScrollToMap = false;
      // The error itself is announced by its own alert below.
      setStatus("");
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function handleSearch(newQuery: SearchQuery) {
    pendingScrollToMap = true;
    setQuery(newQuery);
    // Next resets scroll to the top of the page on navigation, which would
    // undo the scroll-into-view above (and, on a grid click, throw the user
    // back to the top of the page mid-interaction).
    router.push(queryToPath(newQuery), { scroll: false });
  }

  const handleCenterChange = useCallback(
    (center: LatLng) => {
      if (!query) return;
      // The map has moved. The query value is ignored.
      fetchStations(query, roundPoint(center));
    },
    [query],
  );

  function handleGridSquareClick(code: string) {
    const query: SearchQuery = { type: "gridsquare", value: code };
    setQuery(query);
    router.push(queryToPath(query), { scroll: false });
  }

  return (
    <div className="not-prose flex flex-col gap-6">
      <div className="flex flex-col gap-4 p-4 bg-white rounded-lg border border-gray-300 w-full max-w-md">
        <SearchForm
          initialQuery={initialQuery}
          onSearch={handleSearch}
          enableAddressSearch={enableAddressSearch}
        />

        {/* justify-between rather than a fixed gap, so the spinner sits at the
            form's right edge — directly under the Go button that started it. */}
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-1.5 py-2 cursor-pointer text-sm">
            <input
              type="checkbox"
              name="showgridlines"
              checked={showGridSquares}
              onChange={(e) => setShowGridSquares(e.target.checked)}
              className="w-4 h-4 accent-blue-600"
            />
            Show gridsquares
          </label>

          {loading && (
            <p
              aria-hidden="true"
              className="flex items-center gap-2 m-0 text-sm text-gray-500"
            >
              Loading
              <Spinner />
            </p>
          )}
        </div>

        <p aria-live="polite" className="sr-only">
          {status}
        </p>
      </div>

      {showExportLink && (
        <a href="/export" className="text-sm text-blue-600 hover:underline -mt-2">Export to file</a>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      {query && center && (
        <div ref={mapRef} className={`scroll-mt-2 ${MAP_BOX}`}>
          <MapView
            center={center}
            locations={locations}
            openId={openId}
            onOpenIdChange={setOpenId}
            gridSquares={gridSquares}
            showGridSquares={showGridSquares}
            onCenterChange={handleCenterChange}
            onGridClick={handleGridSquareClick}
          />
        </div>
      )}
    </div>
  );
}

function buildApiParams(query: SearchQuery, center?: LatLng): URLSearchParams {
  const p = new URLSearchParams();

  if (center) {
    // The map has been moved.
    p.set("type", "point");
    p.set("lat", center.lat.toString());
    p.set("lng", center.lng.toString());

    const parts = window.location.pathname.split("/");

    if (parts.length === 3 || (parts.length === 4 && parts[2] === "c")) {
      // Use this to popup the infowindow automatically on a callsign query.
      // This call is moved to the top of the list of a multi-call address.
      // Getting it here rather than from the type parameters maintains the
      // order even after a move.
      p.set("init-call", parts[parts.length - 1]);
    }

    return p;
  }

  // Initial query.
  switch (query.type) {
    case "callsign":
      p.set("type", "callsign");
      p.set("value", query.value);
      break;
    case "gridsquare":
      p.set("type", "gridsquare");
      p.set("value", query.value);
      break;
    case "zipcode":
      p.set("type", "zipcode");
      p.set("value", query.value);
      break;
    case "point":
      p.set("type", "point");
      p.set("lat", String(query.lat));
      p.set("lng", String(query.lng));
      break;
  }

  return p;
}
