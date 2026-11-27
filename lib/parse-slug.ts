import { SearchQuery } from './map-types'
import { formatGridSquare, normalizePostalCode } from './utils'

export function parseSlug(slug: string[] | undefined): SearchQuery | null {
  if (!slug || slug.length === 0) return null

  const [first, second, third] = slug

  // /map/p/lat/lng
  if (first === 'p' && second && third) {
    const lat = parseFloat(second)
    const lng = parseFloat(third)
    if (
      Number.isFinite(lat) && lat >= -90 && lat <= 90 &&
      Number.isFinite(lng) && lng >= -180 && lng <= 180
    ) {
      return { type: 'point', lat, lng }
    }
    return null
  }

  // /map/c/KT1F
  if (first === 'c' && second) {
    return { type: 'callsign', value: second.toUpperCase() }
  }

  // /map/g/fn42dt
  if (first === 'g' && second) {
    return { type: 'gridsquare', value: formatGridSquare(second) }
  }

  // /map/z/03086, or /map/z/T2W%204X4 for a Canadian postal code. The segment
  // still carries its encoding here, so the space has to be put back before
  // normalizing — which also lets a hand-typed /map/z/t2w4x4 work.
  if (first === 'z' && second) {
    return { type: 'zipcode', value: normalizePostalCode(decodeSegment(second)) }
  }

  // /map/KT1F  (convenience — single segment, no prefix)
  if (slug.length === 1) {
    return { type: 'callsign', value: first.toUpperCase() }
  }

  return null
}

// A badly encoded segment (a stray % in a hand-edited URL) would otherwise
// throw out of the page's render, so it is left as it came instead and falls
// through to the usual "not a valid zip or postal code".
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

export function queryToPath(query: SearchQuery): string {
  switch (query.type) {
    case 'callsign':  return `/map/${query.value.toUpperCase()}`
    case 'gridsquare': return `/map/g/${query.value.toLowerCase()}`
    case 'zipcode':   return `/map/z/${encodeURIComponent(query.value)}`
    case 'point':     return `/map/p/${query.lat}/${query.lng}`
  }
}
