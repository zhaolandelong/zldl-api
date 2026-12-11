import Fastify, { type FastifyInstance } from 'fastify';
import { healthRoutes } from './routes/health.ts';

export interface AppOptions {
  logger?: boolean;
}

export function buildApp(options: AppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });

  app.register(healthRoutes);

  return app;
}
