import { Request, Response, NextFunction } from 'express';
import authService from '../services/auth.service';
import catchAsync from '../utils/catchAsync';
import { Email } from '../services/email.service';
import { UserResponseDTO } from '../dtos/user.dto'; 
import { RegisterRequest, LoginRequest } from '../dtos/auth.types';
import AppError from '../utils/appError';
import { config } from '../config/envSchema';
// --- HELPER: Handles setting cookies and sending success response ---

export const sendTokensAndResponse = (
    res: Response, 
    status: number, 
    accessToken: string, 
    refreshToken: string, 
    user: any 
) => {
    
    // 1. Shared Base Cookie Options
    const baseCookieOptions = {
        httpOnly: true,
        secure: config.NODE_ENV === 'PRODUCTION',
        sameSite: 'lax' as const, // Helps against CSRF
    };

    // 2. Set Access Token Cookie (Short lived)
    res.cookie('accessToken', accessToken, {
        ...baseCookieOptions,
        expires: new Date(Date.now() + authService.ACCESS_TOKEN_EXP_MS),
    });

    // 3. Set Refresh Token Cookie (Long lived)
    res.cookie('refreshToken', refreshToken, {
        ...baseCookieOptions,
        expires: new Date(Date.now() + authService.REFRESH_TOKEN_EXP_MS),
    }); 

    // 4. DTO Mapping
    const userDTO: UserResponseDTO = {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        role: user.role,
        isActive: user.isActive,
        isVerified: user.isVerified,
    };

    // 5. Final Response
    // We still return tokens in JSON for clients that don't support cookies (like mobile apps)
    res.status(status).json({
        status: 'success',
        token: accessToken,
        refreshToken,
        data: { user: userDTO } 
    });
};

// -------------------------------------------------------------
// CONTROLLER METHODS (Core Auth)
// -------------------------------------------------------------

export const register = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const data = req.body as RegisterRequest; 
    const { user, tokens } = await authService.register(data); 
    sendTokensAndResponse(res, 201, tokens.accessToken, tokens.refreshToken, user);
});

export const login = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const data = req.body as LoginRequest;
    const { user, tokens } = await authService.login(data);
    sendTokensAndResponse(res, 200, tokens.accessToken, tokens.refreshToken, user);
});

export const logout = (req: Request, res: Response) => {
    const cookieOptions = {
        httpOnly: true,
        secure: config.NODE_ENV === 'PRODUCTION',
        sameSite: 'lax' as const,
        path: '/', // Very important to match the path used when setting
    };

    // 1. Clear both tokens from the browser
    res.clearCookie('accessToken', cookieOptions);
    res.clearCookie('refreshToken', cookieOptions);

    // 2. Run service logic to blacklist tokens
    try {
        if (req.cookies.refreshToken) {
            authService.logout(req.cookies.refreshToken);
        }
    } catch (err: any) {
        // We don't block the logout if the token was already expired/invalid
        console.warn("Logout service notice:", err.message);
    }

    res.status(200).json({ 
        status: 'success', 
        message: 'Logged out successfully.' 
    });
};

// -------------------------------------------------------------
// CONTROLLER METHODS (Token Management & Profile)
// -------------------------------------------------------------

export const refreshTokens = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const refreshToken = req.body.refreshToken || req.cookies.refreshToken;

    if (!refreshToken) {
        return next(new AppError('Refresh token missing.', 401));
    }

    const newTokens = await authService.refreshTokens(refreshToken);

    // Set new refresh token cookie (optional, for sliding sessions)
    const cookieOptions = {
        expires: new Date(Date.now() + authService.ACCESS_TOKEN_EXP_MS),
        httpOnly: true,
        secure: config.NODE_ENV === 'PRODUCTION',
    };
    res.cookie('refreshToken', newTokens.refreshToken, cookieOptions);

    res.status(200).json({
        status: 'success',
        token: newTokens.accessToken,
        message: 'Tokens refreshed successfully.'
    });
});

export const getMe = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.user!.id; 
    const user = await authService.getMe(userId); 

    // 🔑 DTO Mapping and Response
    const userDTO: UserResponseDTO = {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        role: user.role,
        isActive: user.isActive,
        isVerified: user.isVerified,
    };
    
    res.status(200).json({
        status: 'success',
        data: { user: userDTO } 
    });
});

// CONTROLLER METHODS (OTP/Password Reset)

export const sendOtp = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    // Expects { email: string } in req.body
    const { email } = req.body;
    await authService.sendOtp(email);

    res.status(200).json({
        status: 'success',
        message: 'OTP sent to email.'
    });
});

export const verifyOtp = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    // Expects { email: string, otp: string } in req.body
    const { email, otp } = req.body;
    await authService.verifyOtp(email, otp);

    res.status(200).json({
        status: 'success',
        message: 'Email verified successfully.'
    });
});

export const forgotPassword = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    // Expects { email: string } in req.body
    const { email } = req.body;
    await authService.forgotPassword(email);

    res.status(200).json({
        status: 'success',
        message: 'Password reset link/OTP sent to email.'
    });
});

export const resetPassword = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    // Expects { email: string, otp: string, newPassword: string } in req.body
    const { email, otp, newPassword } = req.body;
    await authService.resetPassword(email, otp, newPassword);

    res.status(200).json({
        status: 'success',
        message: 'Password reset successful. Please log in.'
    });
});