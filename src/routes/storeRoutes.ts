import { Router } from 'express';
import { StoreController } from '../controllers/storeController';
import { authenticateToken, authorizeRoles } from '../middleware/auth';
import { validateRequest, ratingSchema } from '../middleware/validation';
import { UserRole } from '../entities/User';

const router = Router();
const storeController = new StoreController();

// All routes require authentication
router.use(authenticateToken);

// Routes for normal users
router.get('/', storeController.getStores);
router.post('/rating', validateRequest(ratingSchema), storeController.submitRating);

// Routes for store owners
router.get('/owner/dashboard', authorizeRoles(UserRole.STORE_OWNER), storeController.getStoreOwnerDashboard);

export default router;