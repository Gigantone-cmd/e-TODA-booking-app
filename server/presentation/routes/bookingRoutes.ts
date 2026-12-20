import { Router } from 'express';
import { UserRole } from '../../domain/enums.ts';
import { bookingService } from '../../application/bookingService.ts';
import { dispatchService } from '../../application/dispatchService.ts';
import { parseIdParam, requireAuth, requireRole } from '../middleware.ts';
import type { AuthenticatedRequest } from '../middleware.ts';

export const bookingRouter = Router();

bookingRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const bookings = await bookingService.listBookingsForUser(
      req.sessionUser!.userId,
      req.sessionUser!.role,
    );
    res.json({ bookings });
  } catch (err) {
    next(err);
  }
});

bookingRouter.get('/drivers/ratings', requireAuth, async (_req, res, next) => {
  try {
    const drivers = await dispatchService.listPublicDriverRatings();
    res.json({ drivers });
  } catch (err) {
    next(err);
  }
});

bookingRouter.get('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    const booking = await bookingService.getBookingForUser(
      id,
      req.sessionUser!.userId,
      req.sessionUser!.role,
    );
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

bookingRouter.post(
  '/',
  requireAuth,
  requireRole(UserRole.STUDENT),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const booking = await bookingService.submitBooking(
        req.sessionUser!.userId,
        req.body || {},
      );
      res.status(201).json({ booking });
    } catch (err) {
      next(err);
    }
  },
);

bookingRouter.post(
  '/archive-closed',
  requireAuth,
  requireRole(UserRole.DISPATCHER),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const archivedCount = await bookingService.archiveClosedBookings(
        req.sessionUser!.userId,
        req.sessionUser!.role,
      );
      res.json({ archivedCount });
    } catch (err) {
      next(err);
    }
  },
);

bookingRouter.post(
  '/:id/cancel',
  requireAuth,
  requireRole(UserRole.STUDENT),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = parseIdParam(req.params.id);
      const booking = await bookingService.cancelPendingBooking(
        req.sessionUser!.userId,
        id,
      );
      res.json({ booking });
    } catch (err) {
      next(err);
    }
  },
);

bookingRouter.post(
  '/:id/confirm-arrived',
  requireAuth,
  requireRole(UserRole.STUDENT),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = parseIdParam(req.params.id);
      const booking = await bookingService.confirmPassengerArrived(
        req.sessionUser!.userId,
        id,
      );
      res.json({ booking });
    } catch (err) {
      next(err);
    }
  },
);

bookingRouter.post(
  '/:id/dropoff-issue',
  requireAuth,
  requireRole(UserRole.STUDENT),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = parseIdParam(req.params.id);
      const booking = await bookingService.reportDropoffIssue(
        req.sessionUser!.userId,
        id,
        req.body?.note,
      );
      res.json({ booking });
    } catch (err) {
      next(err);
    }
  },
);

bookingRouter.post('/:id/payment', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    const booking = await bookingService.recordBookingPayment(
      id,
      req.sessionUser!.userId,
      req.sessionUser!.role,
      req.body || {},
    );
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

bookingRouter.post('/:id/archive', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    const booking = await bookingService.archiveBooking(
      id,
      req.sessionUser!.userId,
      req.sessionUser!.role,
    );
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

bookingRouter.post('/:id/unarchive', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    const booking = await bookingService.unarchiveBooking(
      id,
      req.sessionUser!.userId,
      req.sessionUser!.role,
    );
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

bookingRouter.post(
  '/:id/review',
  requireAuth,
  requireRole(UserRole.STUDENT),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = parseIdParam(req.params.id);
      const booking = await bookingService.submitDriverReview(
        id,
        req.sessionUser!.userId,
        req.body?.rating,
        req.body?.comment,
      );
      res.status(201).json({ booking });
    } catch (err) {
      next(err);
    }
  },
);

bookingRouter.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    await bookingService.deleteBooking(
      id,
      req.sessionUser!.userId,
      req.sessionUser!.role,
    );
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});
