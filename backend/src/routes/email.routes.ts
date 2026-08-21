import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { listScheduled, listSent } from '../controllers/email.controller';

const router = Router();

router.use(requireAuth);
router.get('/scheduled', listScheduled);
router.get('/sent', listSent);

export default router;
