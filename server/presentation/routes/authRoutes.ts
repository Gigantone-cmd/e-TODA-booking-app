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

authRouter.post('/register/validate', async (req, res, next) => {
  try {
    await authService.validateRegistration(req.body || {});
    res.json({ valid: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/register', async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const headerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';
    const firebaseIdToken =
      headerToken ||
      (typeof req.body?.firebaseIdToken === 'string' ? req.body.firebaseIdToken.trim() : '');

    if (
      !firebaseIdToken ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(firebaseIdToken)
    ) {
      throw new ServiceError(
        401,
        'Firebase email verification setup is required to complete registration.',
      );
    }

    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(firebaseIdToken);
    } catch {
      throw new ServiceError(
        401,
        'Firebase registration token expired or invalid. Please try creating your account again.',
      );
    }

    const submittedEmail =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!decoded.email || (submittedEmail && decoded.email.toLowerCase() !== submittedEmail)) {
      throw new ServiceError(400, 'Firebase account email does not match submitted email.');
    }

    const result = await authService.register({
      ...(req.body || {}),
      firebaseUid: decoded.uid,
      firebaseEmailVerified: Boolean(decoded.email_verified),
    });

    if (result.loginAllowed !== false && result.token) {
      setSessionCookie(res, result.token);
    }
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/email/verify-firebase', async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const headerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';
    const firebaseIdToken =
      headerToken ||
      (typeof req.body?.firebaseIdToken === 'string' ? req.body.firebaseIdToken.trim() : '');

    if (
      !firebaseIdToken ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(firebaseIdToken)
    ) {
      throw new ServiceError(401, 'Invalid or missing Firebase verification token.');
    }

    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(firebaseIdToken);
    } catch {
      throw new ServiceError(
        401,
        'Firebase session expired or invalid. Please sign in and verify again.',
      );
    }

    const session = await authService.verifyFirebaseEmailForUser({
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: Boolean(decoded.email_verified),
    });

    setSessionCookie(res, session.token);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/email/send-otp', async (req, res, next) => {
  try {
    const result = await authService.sendEmailOtpForAccount(req.body?.email);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/email/verify-otp', async (req, res, next) => {
  try {
    const session = await authService.verifyEmailOtpForUser(req.body || {});
    setSessionCookie(res, session.token);
    res.json(session);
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
    if (!idToken || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(idToken)) {
      throw new ServiceError(401, 'Invalid or missing Firebase ID token.');
    }

    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(idToken);
    } catch {
      throw new ServiceError(
        401,
        'Google sign-in token expired or invalid. Please try again.',
      );
    }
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
      emailVerified: Boolean(decoded.email_verified),
      preferredRole,
    });
    setSessionCookie(res, session.token);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/phone-login', async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const headerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';
    const idToken = headerToken || (typeof req.body?.idToken === 'string' ? req.body.idToken : '');
    if (!idToken || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(idToken)) {
      throw new ServiceError(401, 'Invalid or missing Firebase ID token.');
    }

    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(idToken);
    } catch {
      throw new ServiceError(
        401,
        'Firebase phone verification token expired or invalid. Please try again.',
      );
    }
    if (!decoded.phone_number) {
      throw new ServiceError(400, 'Firebase token does not include a verified phone number.');
    }

    const preferredRole =
      req.body?.role === UserRole.DISPATCHER
        ? UserRole.DISPATCHER
        : req.body?.role === UserRole.DRIVER
        ? UserRole.DRIVER
        : UserRole.STUDENT;

    const session = await authService.loginWithFirebasePhone({
      uid: decoded.uid,
      phoneNumber: decoded.phone_number,
      email: decoded.email,
      fullName: typeof req.body?.fullName === 'string' ? req.body.fullName : decoded.name,
      preferredRole,
    });
    setSessionCookie(res, session.token);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/phone/verify-firebase', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const firebaseIdToken =
      typeof req.body?.firebaseIdToken === 'string' ? req.body.firebaseIdToken.trim() : '';
    if (
      !firebaseIdToken ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(firebaseIdToken)
    ) {
      throw new ServiceError(400, 'Invalid or missing Firebase phone verification token.');
    }

    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(firebaseIdToken);
    } catch {
      throw new ServiceError(
        401,
        'Firebase phone verification expired or invalid. Please verify again.',
      );
    }

    if (!decoded.phone_number) {
      throw new ServiceError(400, 'Firebase token does not include a verified phone number.');
    }

    const context = await authService.verifyFirebasePhoneForUser(
      req.sessionUser!.userId,
      decoded.phone_number,
    );
    res.json(context);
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
