// Feature flags read from the environment.
//
// Server-side only (no NEXT_PUBLIC_ prefix), so these are read at request time
// rather than inlined into the client bundle at build time. That means the
// flags below can be flipped by editing .env and reloading pm2, without a
// rebuild — which matters when the reason for flipping one is a bill running
// up during a traffic spike.
//
// Each flag is passed down to the client components that need it as a prop.

// Google's Places Autocomplete is billed per request, and a street address
// search spends several of them before the user picks anything, so this is the
// one search type with a per-use cost attached. It is off unless explicitly
// turned on: forgetting to set the variable should not cost money, and a
// missing Maps API key would leave the input in the form unable to do anything
// anyway.
export function isAddressSearchEnabled(): boolean {
  return (
    process.env.ENABLE_ADDRESS_SEARCH === "true" &&
    !!process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  );
}
