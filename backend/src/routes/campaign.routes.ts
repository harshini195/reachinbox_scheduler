import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth.middleware';
import { createCampaign } from '../controllers/campaign.controller';

const upload = multer({
  storage: multer.memoryStorage(),
  // 15MB covers the leads file plus a handful of image/doc attachments.
  limits: { fileSize: 15 * 1024 * 1024 },
});

const router = Router();

router.use(requireAuth);
router.post(
  '/',
  upload.fields([
    { name: 'leads', maxCount: 1 },
    { name: 'attachments', maxCount: 5 },
  ]),
  createCampaign
);

export default router;
