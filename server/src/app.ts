import express, { type ErrorRequestHandler } from 'express';
import type { Filters } from '../../shared/dashboard.js';
import { isDate, type Dataset } from './data.js';
import { buildDashboard } from './dashboard.js';

export function createApp(dataset: Dataset, clientDirectory?: string, frontendOrigin?: string) {
  const app = express();
  app.disable('x-powered-by');

  if (frontendOrigin) {
    app.use('/api', (request, response, next) => {
      response.vary('Origin');
      if (request.get('Origin') === frontendOrigin) {
        response.set('Access-Control-Allow-Origin', frontendOrigin);
      }
      next();
    });
  }

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  app.get('/api/dashboard', (request, response) => {
    const { service, startDate, endDate } = request.query;
    let message: string | undefined;
    if (Object.keys(request.query).some(key => !['service', 'startDate', 'endDate'].includes(key))) {
      message = 'Supported filters are service, startDate, and endDate.';
    } else if (service !== undefined && (typeof service !== 'string' || !dataset.meta.services.includes(service))) {
      message = 'Choose a service from the available services.';
    } else if ((startDate !== undefined && !isDate(startDate)) || (endDate !== undefined && !isDate(endDate))) {
      message = 'Dates must be valid calendar dates in YYYY-MM-DD format.';
    } else if (isDate(startDate) && isDate(endDate) && startDate > endDate) {
      message = 'The start date must be on or before the end date.';
    }
    if (message) {
      response.status(400).json({ error: { code: 'INVALID_FILTER', message } });
      return;
    }
    const filters: Filters = {
      service: typeof service === 'string' ? service : undefined,
      startDate: isDate(startDate) ? startDate : undefined,
      endDate: isDate(endDate) ? endDate : undefined,
    };
    response.json(buildDashboard(dataset, filters));
  });

  app.use('/api', (_request, response) => {
    response.status(404).json({ error: { code: 'NOT_FOUND', message: 'API endpoint not found.' } });
  });
  if (clientDirectory) app.use(express.static(clientDirectory));
  const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    console.error(error);
    response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Unable to load dashboard data.' } });
  };
  app.use(handleError);
  return app;
}
