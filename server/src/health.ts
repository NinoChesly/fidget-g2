// The health check: `ok`, and on a deployed server the commit it was deployed from (the VERSION var
// that `npm run deploy -w server` sets), so a server that has drifted from main can be seen.

export function health(version: string | undefined): Response {
  const v = version?.trim();
  return new Response(v ? `ok ${v}` : 'ok');
}
