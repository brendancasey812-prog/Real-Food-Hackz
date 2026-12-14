/**
 * Compare a pathname to a link's href.
 *
 * `trailingSlash: true` in next.config — which the static export needs — means
 * `usePathname()` hands back "/kitchen/" while the nav is written "/kitchen".
 * Compared with `===` those never match, which is why no tab in the sidebar
 * had lit up since that setting went in. Trim the slash off both ends of the
 * comparison and the obvious thing works.
 */
export function samePath(pathname: string, href: string): boolean {
  const trim = (p: string) => (p.length > 1 ? p.replace(/\/+$/, "") : p);
  return trim(pathname) === trim(href);
}
