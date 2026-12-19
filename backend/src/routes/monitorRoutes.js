import { Router } from 'express';
import { z } from 'zod';
import {
  listMonitors,
  createMonitor,
  updateMonitor,
  deleteMonitor,
  checkMonitor,
  listLogs,
} from '../controllers/monitorController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, validateObjectId } from '../middleware/validate.js';
import { checkLimiter } from '../middleware/rateLimiter.js';

const router = Router();

const createMonitorSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  url: z.string().trim().url('Enter a valid URL').max(2048),
  method: z.enum(['GET', 'HEAD']).optional().default('GET'),
  expectedStatus: z.coerce
    .number()
    .int('Expected status must be a whole number')
    .min(100, 'Expected status must be 100-599')
    .max(599, 'Expected status must be 100-599')
    .optional()
    .default(200),
  intervalSec: z.coerce
    .number()
    .int('Interval must be a whole number')
    .min(30, 'Interval must be at least 30 seconds')
    .max(3600, 'Interval must be at most 3600 seconds')
    .optional()
    .default(60),
});

const patchMonitorSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(100).optional(),
    url: z.string().trim().url('Enter a valid URL').max(2048).optional(),
    method: z.enum(['GET', 'HEAD']).optional(),
    expectedStatus: z.coerce.number().int().min(100).max(599).optional(),
    intervalSec: z.coerce.number().int().min(30).max(3600).optional(),
    isPaused: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field is required',
  });

router.use(requireAuth);

router.get('/', listMonitors);
router.post('/', validateBody(createMonitorSchema), createMonitor);
router.patch(
  '/:id',
  validateObjectId('id'),
  validateBody(patchMonitorSchema),
  updateMonitor
);
router.delete('/:id', validateObjectId('id'), deleteMonitor);
router.post('/:id/check', checkLimiter, validateObjectId('id'), checkMonitor);
router.get('/:id/logs', validateObjectId('id'), listLogs);

export default router;
