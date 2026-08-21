import GoogleProvider from 'next-auth/providers/google';
import type { NextAuthOptions } from 'next-auth';
import jwt from 'jsonwebtoken';

/**
 * NextAuth handles the actual Google OAuth flow. On every session read we
 * additionally mint a short-lived HS256 JWT signed with NEXTAUTH_SECRET,
 * which the backend (sharing the same secret) verifies to authenticate API
 * calls - see backend/src/middleware/auth.middleware.ts.
 */
export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  session: { strategy: 'jwt' },
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account && profile) {
        token.sub = (profile as any).sub;
        token.picture = (profile as any).picture;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.sub;
        session.user.image = (token.picture as string) ?? session.user.image;
      }

      const backendToken = jwt.sign(
        {
          sub: token.sub,
          email: session.user?.email,
          name: session.user?.name,
          picture: token.picture,
        },
        process.env.NEXTAUTH_SECRET!,
        { expiresIn: '1h' }
      );

      (session as any).backendToken = backendToken;
      return session;
    },
  },
};
