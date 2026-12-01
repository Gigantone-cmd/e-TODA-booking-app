import type { NextFunction, Request, Response } from 'express';
import { getOrCreateFirebaseUser } from '../../src/db/users.ts';
import { adminAuth } from '../../src/lib/firebase-admin.ts';
import { UserRole } from '../domain/enums.ts';
import { ServiceError, verifySessionToken } from '../application/authService.ts';
import { persistence } from '../infrastructure/database.ts';

export interface AuthenticatedRequest extends Request {
  sessionUser?: {
    userId: number;
    role: UserRole;
  };
}

function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies.etoda_session || null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const payload = verifySessionToken(token);
  if (payload) {
    req.sessionUser = { userId: payload.userId, role: payload.role };
    next();
    return;
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    await persistence.ensureSeeded();
    const dbUser = await getOrCreateFirebaseUser({
      uid: decodedToken.uid,
      email: decodedToken.email || `${decodedToken.uid}@firebase.local`,
      fullName: decodedToken.name,
    });
    if (!dbUser) {
      clearSessionCookie(res);
      res.status(403).json({
        error: 'Account not found. Please contact a TODA Dispatcher to create your account.',
      });
      return;
    }
    req.sessionUser = {
      userId: dbUser.id,
      role: dbUser.role as UserRole,
    };
    next();
  } catch (error) {
    console.error('Error verifying auth token:', error);
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.sessionUser || !allowedRoles.includes(req.sessionUser.role)) {
      res.status(403).json({ error: 'You do not have permission for this action.' });
      return;
    }
    next();
  };
}

export function setSessionCookie(res: Response, token: string) {
  res.setHeader(
    'Set-Cookie',
    `etoda_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`,
  );
}

export function clearSessionCookie(res: Response) {
  res.setHeader(
    'Set-Cookie',
    'etoda_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
  );
}

export function parseIdParam(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new ServiceError(400, 'Invalid record identifier.');
  }
  return num;
}

export function apiErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof ServiceError) {
    res.status(err.status).json({
      error: err.message,
      fieldErrors: err.fieldErrors,
    });
    return;
  }
  if (
    err instanceof Error &&
    typeof (err as Error & { status?: unknown }).status === 'number'
  ) {
    const status = (err as Error & { status: number }).status;
    res.status(status).json({ error: err.message });
    return;
  }
  console.error('Unhandled API error:', err);
  res.status(500).json({ error: 'Internal server error.' });
}
