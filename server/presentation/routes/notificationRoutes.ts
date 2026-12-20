import { Router } from 'express';
import { ServiceError } from '../../application/authService.ts';
import { notificationService } from '../../application/notificationService.ts';
import { parseIdParam, requireAuth } from '../middleware.ts';
import type { AuthenticatedRequest } from '../middleware.ts';

export const notificationRouter = Router();

notificationRouter.use(requireAuth);

notificationRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const notifications = await notificationService.listForUser(req.sessionUser!.userId);
    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

notificationRouter.post('/read-all', async (req: AuthenticatedRequest, res, next) => {
  try {
    const updatedCount = await notificationService.markAllRead(req.sessionUser!.userId);
    res.json({ updatedCount });
  } catch (err) {
    next(err);
  }
});

notificationRouter.post('/:id/read', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = parseIdParam(req.params.id);
    const notification = await notificationService.markRead(id, req.sessionUser!.userId);
    if (!notification) {
      throw new ServiceError(404, 'Notification not found.');
    }
    res.json({ notification });
  } catch (err) {
    next(err);
  }
});
