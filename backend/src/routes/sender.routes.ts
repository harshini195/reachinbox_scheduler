import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { createEtherealSender, listSenders, updateSenderLimit } from '../controllers/sender.controller';

const router = Router();

router.use(requireAuth);
router.get('/', listSenders);
router.post('/ethereal', createEtherealSender);
router.patch('/:id/limit', updateSenderLimit);

export default router;
