import MapsProvider from '@/components/MapsProvider'
import { isAddressSearchEnabled } from '@/lib/features'

export default function MapLayout({ children }: { children: React.ReactNode }) {
  // Address autocomplete is the only thing under this route that uses the
  // Google Maps JS API — the map itself is MapLibre. With the search turned
  // off there is nothing to provide, so the script is never loaded and the
  // API key never reaches the browser.
  if (!isAddressSearchEnabled()) {
    return <>{children}</>
  }

  return (
    <MapsProvider>
      {children}
    </MapsProvider>
  )
}
