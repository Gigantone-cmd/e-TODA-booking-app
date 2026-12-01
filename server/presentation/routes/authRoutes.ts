import { Router } from 'express';
import { adminAuth } from '../../../src/lib/firebase-admin.ts';
import { UserRole } from '../../domain/enums.ts';
import { authService, ServiceError } from '../../application/authService.ts';
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
} from '../middleware.ts';
import type { AuthenticatedRequest } from '../middleware.ts';

export const authRouter = Router();

authRouter.post('/register', async (req, res, next) => {
  try {
    const session = await authService.register(req.body || {});
    setSessionCookie(res, session.token);
    res.status(201).json(session);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const session = await authService.login(req.body || {});
    setSessionCookie(res, session.token);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/google', async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const headerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';
    const idToken = headerToken || (typeof req.body?.idToken === 'string' ? req.body.idToken : '');
    if (!idToken) {
      throw new ServiceError(401, 'Missing Firebase ID token.');
    }

    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email) {
      throw new ServiceError(400, 'Google account email is required.');
    }

    const preferredRole =
      req.body?.role === UserRole.DISPATCHER
        ? UserRole.DISPATCHER
        : req.body?.role === UserRole.DRIVER
        ? UserRole.DRIVER
        : UserRole.STUDENT;

    const session = await authService.loginWithFirebase({
      uid: decoded.uid,
      email: decoded.email,
      fullName: decoded.name,
      preferredRole,
    });
    setSessionCookie(res, session.token);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const context = await authService.getSessionContext(req.sessionUser!.userId);
    if (!context) {
      clearSessionCookie(res);
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    res.json(context);
  } catch (err) {
    next(err);
  }
});

authRouter.patch('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const context = await authService.updateOwnProfile(
      req.sessionUser!.userId,
      req.body || {},
    );
    res.json(context);
  } catch (err) {
    next(err);
  }
});

authRouter.delete('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    await authService.deleteOwnAccount(
      req.sessionUser!.userId,
      typeof req.body?.confirmation === 'string' ? req.body.confirmation : undefined,
    );
    clearSessionCookie(res);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});
