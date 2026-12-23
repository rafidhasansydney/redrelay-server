import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';

export const userRoutes = Router();
userRoutes.get('/me', requireAuth, (req, res) => {
  const { id, name, email, image, role, status, bloodGroup, district, upazila } = req.user;
  res.json({ user: { id, name, email, image, role, status, bloodGroup, district, upazila } });
});
