// The session's socket for the app in a browser: the page's own server, unless the build names another (VITE_FIDGET_URL).

export function sessionUrl(page: Pick<Location, 'protocol' | 'host'>, named: unknown): string {
  if (typeof named === 'string' && named !== '') return named;
  return `${page.protocol === 'https:' ? 'wss' : 'ws'}://${page.host}/session`;
}
