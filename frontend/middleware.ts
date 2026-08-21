export { default } from 'next-auth/middleware';

// Protects everything under /dashboard - unauthenticated visitors are
// bounced to the NextAuth sign-in flow automatically.
export const config = {
  matcher: ['/dashboard/:path*'],
};
