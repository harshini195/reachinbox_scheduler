import { Router } from 'express';
import { requireAuth, AuthedRequest } from '../middleware/auth.middleware';

const router = Router();

// Lets the frontend verify the current backend token / fetch the resolved
// local user id (e.g. right after first login).
router.get('/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

export default router;
