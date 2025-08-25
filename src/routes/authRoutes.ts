import { Router } from 'express';
import { AuthController } from '../controllers/authController';
import { validateRequest, registerSchema, loginSchema, updatePasswordSchema } from '../middleware/validation';
import { authenticateToken } from '../middleware/auth';

const router = Router();
const authController = new AuthController();

router.post('/register', validateRequest(registerSchema), authController.register);
router.post('/login', validateRequest(loginSchema), authController.login);
router.put('/update-password', authenticateToken, validateRequest(updatePasswordSchema), authController.updatePassword);

export default router;

