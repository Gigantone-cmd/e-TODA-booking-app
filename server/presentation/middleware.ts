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

function extractTokens(req: Request): {
  bearerToken: string | null;
  cookieToken: string | null;
} {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim() || null
      : null;
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies.etoda_session || null;
  return { bearerToken, cookieToken };
}

function isJwtShape(token: string): boolean {
  return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token);
}

function hasValidCsrfOriginOrHeader(req: Request): boolean {
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  const forwardedHost = req.headers['x-forwarded-host'];
  const expectedHost = (
    Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost || req.headers.host || ''
  )
    .split(',')[0]
    .trim();
  if (!origin || !expectedHost) return false;
  try {
    return new URL(origin).host === expectedHost;
  } catch {
    return false;
  }
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  const { bearerToken, cookieToken } = extractTokens(req);
  const token = bearerToken || cookieToken;
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const payload = verifySessionToken(token);
  if (payload) {
    const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
    if (!bearerToken && cookieToken && isMutation && !hasValidCsrfOriginOrHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    req.sessionUser = { userId: payload.userId, role: payload.role };
    next();
    return;
  }

  // If the client presented an invalid/stale 2-part session token (e.g. expired cookie
  // or cookie from a prior server restart), clear it instead of sending it to Firebase.
  if (!isJwtShape(token)) {
    if (cookieToken) {
      clearSessionCookie(res);
    }
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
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
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    if (
      code !== 'auth/argument-error' &&
      code !== 'auth/id-token-expired' &&
      code !== 'auth/id-token-revoked' &&
      code !== 'auth/invalid-id-token'
    ) {
      console.warn('Auth token verification failed:', code || 'unknown');
    }
    if (cookieToken) {
      clearSessionCookie(res);
    }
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

function isHttpsRequest(res: Response): boolean {
  const req = res.req;
  if (!req) return false;
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

export function setSessionCookie(res: Response, token: string) {
  const attrs = isHttpsRequest(res)
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; HttpOnly; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `etoda_session=${encodeURIComponent(token)}; ${attrs}; Max-Age=${7 * 24 * 60 * 60}`,
  );
}

export function clearSessionCookie(res: Response) {
  const attrs = isHttpsRequest(res)
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; HttpOnly; SameSite=Lax';
  res.setHeader('Set-Cookie', `etoda_session=; ${attrs}; Max-Age=0`);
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
      ...(err.details || {}),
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
