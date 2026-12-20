import { Router } from 'express';
import { UserRole } from '../../domain/enums.ts';
import { ServiceError } from '../../application/authService.ts';
import { bookingService } from '../../application/bookingService.ts';
import { dispatchService } from '../../application/dispatchService.ts';
import { parseIdParam, requireAuth, requireRole } from '../middleware.ts';
import type { AuthenticatedRequest } from '../middleware.ts';

export const dispatchRouter = Router();

dispatchRouter.use(requireAuth, requireRole(UserRole.DISPATCHER));

dispatchRouter.get('/drivers', async (_req, res, next) => {
  try {
    const drivers = await dispatchService.listDriverQueue();
    res.json({ drivers });
  } catch (err) {
    next(err);
  }
});

dispatchRouter.patch('/drivers/:id/availability', async (req: AuthenticatedRequest, res, next) => {
  try {
    const driverId = parseIdParam(req.params.id);
    const driver = await dispatchService.setDriverAvailability(
      req.sessionUser!.userId,
      req.sessionUser!.role,
      driverId,
      req.body?.availability,
    );
    res.json({ driver });
  } catch (err) {
    next(err);
  }
});

dispatchRouter.post('/bookings/:id/assign', async (req, res, next) => {
  try {
    const bookingId = parseIdParam(req.params.id);
    const driverId = Number(req.body?.driverId);
    if (!Number.isInteger(driverId) || driverId <= 0) {
      throw new ServiceError(400, 'Please select an available driver to assign.');
    }
    const booking = await dispatchService.assignDriver(bookingId, driverId);
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

dispatchRouter.post('/bookings/:id/reject', async (req, res, next) => {
  try {
    const bookingId = parseIdParam(req.params.id);
    const booking = await dispatchService.rejectBooking(bookingId, req.body?.reason);
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

dispatchRouter.post('/bookings/:id/cancel-assignment', async (req, res, next) => {
  try {
    const bookingId = parseIdParam(req.params.id);
    const booking = await dispatchService.cancelAssignment(bookingId, req.body?.reason);
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

dispatchRouter.post('/bookings/:id/complete', async (req: AuthenticatedRequest, res, next) => {
  try {
    const bookingId = parseIdParam(req.params.id);
    const booking = await bookingService.markBookingCompletedByStaff(
      bookingId,
      req.sessionUser!.userId,
      UserRole.DISPATCHER,
    );
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

dispatchRouter.get('/users', async (_req, res, next) => {
  try {
    const users = await dispatchService.listUserRecords();
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

dispatchRouter.post('/users', async (req, res, next) => {
  try {
    const user = await dispatchService.createUserRecord(req.body || {});
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

dispatchRouter.patch('/users/:id', async (req, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    const user = await dispatchService.updateUserRecord(id, req.body || {});
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

dispatchRouter.delete('/users/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    await dispatchService.deleteUserRecord(id, req.sessionUser!.userId);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

dispatchRouter.delete('/drivers/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const driverId = parseIdParam(req.params.id);
    await dispatchService.deleteDriverRecord(driverId, req.sessionUser!.userId);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

dispatchRouter.delete('/reviews/:id', async (req, res, next) => {
  try {
    const reviewId = parseIdParam(req.params.id);
    await dispatchService.deleteDriverReview(reviewId);
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});
