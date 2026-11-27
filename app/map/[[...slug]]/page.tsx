import { parseSlug } from "@/lib/parse-slug";
import MapPage from "@/components/MapPage";
import PageLayout from "@/components/page-layout";
import { cookies } from "next/headers";
import { verifySessionToken, COOKIE_NAME } from "@/lib/auth";
import Link from "next/link";
import { isAddressSearchEnabled } from "@/lib/features";

interface Props {
  params: { slug?: string[] };
}

export default async function MapSlugPage({ params }: Props) {
  const { slug } = await params;
  const query = parseSlug(slug);
  const addressSearch = isAddressSearchEnabled();

  let isAuthenticated = false;
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (token) {
      await verifySessionToken(token);
      isAuthenticated = true;
    }
  } catch {
    // not authenticated
  }

  return (
    <PageLayout title="Amateur Radio License Map">

      <details className="collapse collapse-arrow bg-base-100 rounded-lg border border-gray-300 -mt-2 sm:-mt-5 mb-5">
        <summary className="collapse-title font-semibold">
          Click to show instructions
        </summary>
        <div className="collapse-content text-sm">
          <p className="mt-0">
            Use this map to find amateur radio license holders in the USA and
            Canada.{" "}
            <Link href="/about">Click here</Link> for more general info and history.
          </p>
          <ul>
            <li>
              {addressSearch
                ? "Select the type of input (callsign, gridsquare, zip / postal code or street address)."
                : "Select the type of input (callsign, gridsquare or zip / postal code)."}
            </li>
            <li>Enter an appropriate search value.</li>
            <li>Press Enter or hit the Go button.</li>
            <li>
              Or use “Near me” to center the map on where you are, if your
              browser is willing to share that.
            </li>
            <li>
              The map appears below the search box, and the page scrolls down to
              it.
            </li>
          </ul>
          <p>The selection determines the center of the map. For Canadian postal codes, we only search on the FSA which is first three characters. Extra characters are ignored.</p>
          <p>
            When the map appears, you can adjust the zoom level and drag the map
            around. If you’re looking at a sparsely populated area, you might
            need to zoom out. To scroll the page itself, swipe on the area above
            the map rather than on the map.
          </p>
          <p>
            After two seconds of not moving, it will reload with stations for
            the new area. You can also click on the gridsquare labels to center
            the map on that square. Use the “Show gridsquares” checkbox to
            temporarily remove the gridsquare lines and labels if they get in
            the way.
          </p>
          <p className="mb-0">Click on a marker to see a popup of name and address info.</p>
        </div>
      </details>

      <MapPage
        initialQuery={query}
        showExportLink={isAuthenticated}
        enableAddressSearch={addressSearch}
      />
    </PageLayout>
  );
}
