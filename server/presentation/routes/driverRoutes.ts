import { Router } from 'express';
import { UserRole } from '../../domain/enums.ts';
import { authService, ServiceError } from '../../application/authService.ts';
import { bookingService } from '../../application/bookingService.ts';
import { dispatchService } from '../../application/dispatchService.ts';
import { parseIdParam, requireAuth, requireRole } from '../middleware.ts';
import type { AuthenticatedRequest } from '../middleware.ts';

export const driverRouter = Router();

driverRouter.use(requireAuth, requireRole(UserRole.DRIVER));

driverRouter.post('/bookings/:id/arrived', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    const booking = await bookingService.markDriverArrived(req.sessionUser!.userId, id);
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

driverRouter.post('/bookings/:id/start', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    const booking = await bookingService.startTrip(req.sessionUser!.userId, id);
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

driverRouter.post('/bookings/:id/complete', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    const booking = await bookingService.completeTrip(req.sessionUser!.userId, id);
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

driverRouter.post('/bookings/:id/mark-completed', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    const booking = await bookingService.markBookingCompletedByStaff(
      id,
      req.sessionUser!.userId,
      UserRole.DRIVER,
    );
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

driverRouter.post('/bookings/:id/speed', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    const booking = await bookingService.updateTripSpeed(
      req.sessionUser!.userId,
      id,
      req.body?.speedKmh,
    );
    res.json({ booking });
  } catch (err) {
    next(err);
  }
});

driverRouter.patch('/availability', async (req: AuthenticatedRequest, res, next) => {
  try {
    const context = await authService.getSessionContext(req.sessionUser!.userId);
    if (!context?.driver) {
      throw new ServiceError(404, 'Driver profile not found.');
    }
    const driver = await dispatchService.setDriverAvailability(
      req.sessionUser!.userId,
      req.sessionUser!.role,
      context.driver.id,
      req.body?.availability,
    );
    res.json({ driver });
  } catch (err) {
    next(err);
  }
});

driverRouter.get('/reviews', async (req: AuthenticatedRequest, res, next) => {
  try {
    const summary = await dispatchService.listReviewsForDriverUser(req.sessionUser!.userId);
    res.json(summary);
  } catch (err) {
    next(err);
  }
});
