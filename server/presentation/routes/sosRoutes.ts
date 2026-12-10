import { Router } from 'express';
import { UserRole } from '../../domain/enums.ts';
import { sosService } from '../../application/sosService.ts';
import { parseIdParam, requireAuth, requireRole } from '../middleware.ts';
import type { AuthenticatedRequest } from '../middleware.ts';

export const sosRouter = Router();

sosRouter.use(requireAuth);

sosRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const alerts = await sosService.listAlertsForUser(
      req.sessionUser!.userId,
      req.sessionUser!.role,
    );
    res.json({ alerts });
  } catch (err) {
    next(err);
  }
});

sosRouter.post(
  '/',
  requireRole(UserRole.STUDENT, UserRole.DRIVER),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const alert = await sosService.createAlert(
        req.sessionUser!.userId,
        req.sessionUser!.role,
        req.body || {},
      );
      res.status(201).json({ alert });
    } catch (err) {
      next(err);
    }
  },
);

sosRouter.post(
  '/:id/acknowledge',
  requireRole(UserRole.DISPATCHER),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = parseIdParam(req.params.id);
      const alert = await sosService.acknowledgeAlert(id, req.sessionUser!.userId);
      res.json({ alert });
    } catch (err) {
      next(err);
    }
  },
);

sosRouter.post(
  '/:id/resolve',
  requireRole(UserRole.DISPATCHER),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = parseIdParam(req.params.id);
      const note =
        typeof req.body?.resolutionNote === 'string' ? req.body.resolutionNote : undefined;
      const alert = await sosService.resolveAlert(
        id,
        req.sessionUser!.userId,
        note,
      );
      res.json({ alert });
    } catch (err) {
      next(err);
    }
  },
);
