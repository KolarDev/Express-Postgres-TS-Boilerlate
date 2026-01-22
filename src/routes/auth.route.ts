import { Router } from 'express';
import { 
    register, 
    login, 
    logout, 
    refreshTokens,
    getMe, 
    sendOtp,
    verifyOtp,
    forgotPassword,
    resetPassword
} from '../controllers/auth.controller';
import { protect } from '../middlewares/auth.middleware'; 
import { validate } from '../middlewares/validate.middleware'; 
import { registerSchema, 
    loginSchema, 
    emailSchema,
    verifyOtpSchema,
    resetPasswordSchema
} from '../schemas/auth.schema'; 

const router: Router = Router();

// CORE AUTHENTICATION ROUTES (Public)

router.post('/register', validate(registerSchema), register);
router.post('/login', validate(loginSchema), login);
router.post('/logout', logout); 

// TOKEN MANAGEMENT ROUTES (Public/Semi-Protected)

// Used to get a new access token using the refresh token cookie
router.post('/refresh', refreshTokens); 

// OTP & PASSWORD RESET ROUTES (Public)

// Request OTP for account verification/password reset
router.post('/send-otp', validate(emailSchema), sendOtp); 

// Verify OTP for account verification
router.post('/verify-otp', validate(verifyOtpSchema), verifyOtp); 

// Initiates password reset process (sends OTP)
router.post('/forgot-password', validate(emailSchema), forgotPassword); 

// Finalizes password reset
router.post('/reset-password', validate(resetPasswordSchema), resetPassword);

// PROTECTED ROUTES

router.get('/me', protect, getMe); 

export default router;