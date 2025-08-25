// src/routes/adminRoutes.ts
import { Router } from 'express';
import { AdminController } from '../controllers/adminController';
import { authenticateToken, authorizeRoles } from '../middleware/auth';
import { validateRequest, createUserSchema, createStoreSchema } from '../middleware/validation';
import { UserRole } from '../entities/User';

const router = Router();
const adminController = new AdminController();

// All admin routes require authentication and admin role
router.use(authenticateToken);
router.use(authorizeRoles(UserRole.ADMIN));

router.get('/dashboard', adminController.getDashboard);
router.post('/users', validateRequest(createUserSchema), adminController.createUser);
router.post('/stores', validateRequest(createStoreSchema), adminController.createStore);
router.get('/stores', adminController.getStores);
router.get('/users', adminController.getUsers);
router.get('/users/:id', adminController.getUserById);

export default router;