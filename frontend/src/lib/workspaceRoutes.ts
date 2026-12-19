export const WORKSPACE_ROUTE_PREFIXES = [
  '/dashboard',
  '/journeys',
  '/assessments',
  '/revision',
  '/topics',
  '/profile',
  '/chat',
] as const;

export type WorkspaceNavHref =
  | '/dashboard'
  | '/journeys'
  | '/assessments'
  | '/revision'
  | '/chat'
  | '/profile';

/**
 * Determine whether a pathname renders inside the authenticated AppLayout workspace shell.
 */
export function isWorkspaceRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return WORKSPACE_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Resolve the single active workspace navigation destination for a pathname.
 * Ensures exactly one item is highlighted at any time across nested routes.
 */
export function getActiveNavDestination(pathname: string | null | undefined): WorkspaceNavHref {
  if (!pathname) return '/dashboard';
  if (pathname.startsWith('/assessments') || pathname.includes('/assessment')) {
    return '/assessments';
  }
  if (pathname.startsWith('/journeys') || pathname.startsWith('/topics')) {
    return '/journeys';
  }
  if (pathname.startsWith('/revision')) return '/revision';
  if (pathname.startsWith('/chat')) return '/chat';
  if (pathname.startsWith('/profile')) return '/profile';
  return '/dashboard';
}

/**
 * Resolve a clean mobile header title for workspace routes.
 */
export function getWorkspacePageTitle(pathname: string | null | undefined): string {
  const destination = getActiveNavDestination(pathname);
  if (pathname?.startsWith('/topics') && !pathname.includes('/assessment')) {
    return 'Learning Topic';
  }
  switch (destination) {
    case '/journeys':
      return 'Journeys';
    case '/assessments':
      return 'Assessments';
    case '/revision':
      return 'Revision Center';
    case '/chat':
      return 'AI Mentor';
    case '/profile':
      return 'Knowledge Profile';
    case '/dashboard':
    default:
      return 'Dashboard';
  }
}
