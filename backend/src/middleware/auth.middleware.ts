import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { prisma } from '../db/client';

export interface AuthedRequest extends Request {
  user?: { id: string; email: string; name: string };
}

interface BackendTokenPayload {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

/**
 * Verifies the short-lived JWT issued by the frontend's NextAuth instance
 * (signed with the same NEXTAUTH_SECRET) and upserts a local User row from
 * the Google profile it carries. This avoids duplicating Google OAuth logic
 * in the backend while still giving every API route a real authenticated
 * user to scope data to.
 */
export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing bearer token' });
    }

    const token = header.slice('Bearer '.length);
    const payload = jwt.verify(token, config.nextAuthSecret) as BackendTokenPayload;

    if (!payload.sub || !payload.email) {
      return res.status(401).json({ error: 'Malformed token' });
    }

    const user = await prisma.user.upsert({
      where: { googleId: payload.sub },
      update: { email: payload.email, name: payload.name, avatar: payload.picture },
      create: {
        googleId: payload.sub,
        email: payload.email,
        name: payload.name ?? payload.email,
        avatar: payload.picture,
      },
    });

    req.user = { id: user.id, email: user.email, name: user.name };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}
