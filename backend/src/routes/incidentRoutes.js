import { Router } from 'express';
import { z } from 'zod';
import { listIncidents, updateIncident } from '../controllers/incidentController.js';
import { requireAuth } from '../middleware/auth.js';
import {
  validateBody,
  validateQuery,
  validateObjectId,
} from '../middleware/validate.js';

const router = Router();

const listQuerySchema = z.object({
  status: z.enum(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']).optional(),
});

const updateIncidentSchema = z
  .object({
    status: z.enum(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']).optional(),
    notes: z.string().max(1000, 'Notes must be 1000 characters or less').optional(),
  })
  .refine((data) => data.status !== undefined || data.notes !== undefined, {
    message: 'Provide a status or notes to update',
  });

router.use(requireAuth);

router.get('/', validateQuery(listQuerySchema), listIncidents);
router.patch(
  '/:id',
  validateObjectId('id'),
  validateBody(updateIncidentSchema),
  updateIncident
);

export default router;
