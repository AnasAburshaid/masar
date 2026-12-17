export const WORKSPACE_ROUTE_PREFIXES = [
  '/dashboard',
  '/journeys',
  '/assessments',
  '/revision',
  '/topics',
  '/profile',
  '/chat',
] as const;

/**
 * Determine whether a pathname renders inside the authenticated AppLayout workspace shell.
 */
export function isWorkspaceRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return WORKSPACE_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Resolve a clean mobile header title for workspace routes.
 */
export function getWorkspacePageTitle(pathname: string | null | undefined): string {
  if (!pathname) return 'Dashboard';
  if (pathname.startsWith('/journeys')) return 'Journeys';
  if (pathname.startsWith('/assessments') || pathname.includes('/assessment')) {
    return 'Assessments';
  }
  if (pathname.startsWith('/revision')) return 'Revision Center';
  if (pathname.startsWith('/chat')) return 'AI Mentor';
  if (pathname.startsWith('/profile')) return 'Knowledge Profile';
  if (pathname.startsWith('/topics')) return 'Learning Topic';
  return 'Dashboard';
}
