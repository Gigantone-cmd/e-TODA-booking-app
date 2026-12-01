import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import { apiErrorHandler } from './server/presentation/middleware.ts';
import { authRouter } from './server/presentation/routes/authRoutes.ts';
import { bookingRouter } from './server/presentation/routes/bookingRoutes.ts';
import { dispatchRouter } from './server/presentation/routes/dispatchRoutes.ts';
import { driverRouter } from './server/presentation/routes/driverRoutes.ts';
import { notificationRouter } from './server/presentation/routes/notificationRoutes.ts';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/config/maps', (_req, res) => {
    const rawKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_PLATFORM_API_KEY ||
      process.env.GMAPS_API_KEY ||
      ''
    ).trim();
    const apiKey =
      !rawKey ||
      rawKey === 'MY_GOOGLE_MAPS_API_KEY' ||
      rawKey === 'YOUR_GOOGLE_MAPS_API_KEY'
        ? ''
        : rawKey;
    res.json({ apiKey });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/bookings', bookingRouter);
  app.use('/api/driver', driverRouter);
  app.use('/api/dispatch', dispatchRouter);
  app.use('/api/notifications', notificationRouter);

  app.use('/api', apiErrorHandler);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`e-TODA Bulan server running on http://0.0.0.0:${port}`);
  });
}

startServer();
