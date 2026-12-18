/**
 * Resolve a `public/` asset against Vite's BASE_URL, so a literal path works
 * from `/` in dev and from the CDN release prefix in production. Vite cannot
 * rewrite string literals in JSX; the pod serves no static files.
 */
export function asset(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base}${path.replace(/^\//, '')}`;
}
