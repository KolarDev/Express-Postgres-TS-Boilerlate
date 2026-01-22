import { Request, Response, NextFunction } from 'express';
import { redis } from '../lib/redis';
import AuthService from '../services/auth.service';
import catchAsync from '../utils/catchAsync';
import AppError from '../utils/appError';
import { prisma } from '../lib/prisma'; 
import { JWTPayload } from '../dtos/auth.types'; 
import { DecodedJwtUser } from '../types/express/express';

const USER_CACHE_TTL = 3600; // 1 hour

export const protect = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    let token: string | undefined;

    // 1) Get token from Header or Cookies
    if (req.headers.authorization?.startsWith('Bearer')) {
        token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies?.accessToken) {
        token = req.cookies.accessToken;
    }

    if (!token) {
        return next(new AppError('You are not logged in!', 401));
    }

    // 2) Verify token
    const decoded = AuthService.verifyAccessToken(token) as JWTPayload;

    // 3) CHECK REDIS CACHE FIRST 🚀
    const cacheKey = `user:${decoded.id}`;
    const cachedUser = await redis.get(cacheKey);
    
    let currentUser;

    if (cachedUser) {
        currentUser = JSON.parse(cachedUser);
        // Convert string date back to Date object for the revocation check
        currentUser.tokenIssuedAt = new Date(currentUser.tokenIssuedAt);
    } else {
        // 4) CACHE MISS -> Fetch from Database
        currentUser = await prisma.user.findUnique({
            where: { id: decoded.id },
            select: { 
                id: true, 
                email: true, 
                isActive: true, 
                isVerified: true,
                tokenIssuedAt: true,
                role: true, 
            }
        });

        if (currentUser) {
            // Store in Redis for next time
            await redis.set(cacheKey, JSON.stringify(currentUser), 'EX', USER_CACHE_TTL);
        }
    }

    if (!currentUser) {
        return next(new AppError('The user belonging to this token no longer exists.', 401));
    }

    // 5) Check for Deactivation
    if (!currentUser.isActive) {
        return next(new AppError('Your account has been deactivated.', 403));
    }
    
    // 6) Check for Token Revocation
    const tokenRevocationTime = Math.floor(currentUser.tokenIssuedAt.getTime() / 1000);
    if (decoded.iat && decoded.iat < tokenRevocationTime) {
        return next(new AppError('Session invalidated. Please log in again.', 401));
    }

    // 7) GRANT ACCESS
    req.user = { 
        id: currentUser.id,
        email: currentUser.email,
        role: currentUser.role,
        isActive: currentUser.isActive,
        isVerified: currentUser.isVerified,
        tokenIssuedAt: tokenRevocationTime,     
        iat: decoded.iat,
        exp: decoded.exp,
    } as DecodedJwtUser;
    
    next();
});


// Middleware to restrict access based on user role

export const restrictTo = (...roles: string[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return next(new AppError('You do not have permission to perform this action', 403));
        }
        next();
    };
};