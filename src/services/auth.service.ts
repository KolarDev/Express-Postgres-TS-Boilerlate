import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config/envSchema'; 
import { Email } from './email.service'; 
import AppError from '../utils/appError'; 
import { emailQueue } from '../queues/email.queue';

// --- Repository and Type Imports ---
import { UserRepository } from '../repositories/user.repository';
import { IUserRepository } from '../repositories/user.repository'; 
import { JWTPayload, AuthTokens, RegisterRequest, LoginRequest } from '../dtos/auth.types';

const ACCESS_TOKEN_EXP_MS = 15 * 60 * 1000; // 15 minutes in ms 
const REFRESH_TOKEN_EXP_MS = 7 * 24 * 60 * 60 * 1000; // 7 days in ms

// --- AuthService Class ---
export class AuthService {
    // Constants from environment variables
    private readonly JWT_SECRET = config.JWT_SECRET;
    private readonly JWT_REFRESH_SECRET = config.JWT_REFRESH_SECRET;
    private readonly JWT_EXPIRES_IN = config.JWT_ACCESS_EXPIRES_IN;
    private readonly JWT_REFRESH_EXPIRES_IN = config.JWT_REFRESH_EXPIRES_IN;
    public readonly ACCESS_TOKEN_EXP_MS = ACCESS_TOKEN_EXP_MS;
    public readonly REFRESH_TOKEN_EXP_MS = REFRESH_TOKEN_EXP_MS;

    // 🔑 Repository Injection (Dependency Inversion Principle)
    private userRepository: IUserRepository;

    constructor(userRepository: IUserRepository) {
        this.userRepository = userRepository;
    }

    // --- HASHING & TOKEN UTILITIES ---

    async hashPassword(password: string): Promise<string> {
        return bcrypt.hash(password, 12); 
    }

    async comparePassword(password: string, hash: string): Promise<boolean> {
        return bcrypt.compare(password, hash);
    }

    generateTokens(payload: Omit<JWTPayload, 'iat' | 'exp'>): AuthTokens {
        const accessToken = jwt.sign(payload, this.JWT_SECRET,
            {
                algorithm: "HS256",
                expiresIn: this.JWT_EXPIRES_IN
            } as jwt.SignOptions
        );

        const refreshToken = jwt.sign(payload, this.JWT_REFRESH_SECRET,
            {
                algorithm: "HS256",
                expiresIn: this.JWT_REFRESH_EXPIRES_IN
            } as jwt.SignOptions
        );

        return {
            accessToken,
            refreshToken,
            expiresIn: this.ACCESS_TOKEN_EXP_MS,
        };
    }

    verifyAccessToken(token: string): JWTPayload {
        return jwt.verify(token, this.JWT_SECRET) as JWTPayload;
    }

    verifyRefreshToken(token: string): JWTPayload {
        return jwt.verify(token, this.JWT_REFRESH_SECRET) as JWTPayload;
    }
    
    // --- CORE AUTH LOGIC ---

    async register(data: RegisterRequest) {
        // 🔑 Repository call
        const existingUser = await this.userRepository.findByEmail(data.email); 

        if (existingUser) {
            throw new AppError('Email address already registered.', 409);
        }
        
        const hashedPassword = await this.hashPassword(data.password);
        
        // 🔑 Repository call to create the user
        const user = await this.userRepository.create(data, hashedPassword); 
        
        const tokens = this.generateTokens({
            id: user.id,
            email: user.email,
            role: user.role,
            isActive: user.isActive,
            isVerified: user.isVerified,
            tokenIssuedAt: user.tokenIssuedAt.getTime() / 1000,
        });

        await this._handleOtp(user.email, "sendOtp", "Confirm your email address");

        return { user, tokens };
    }

    async login(data: LoginRequest) {
        // 🔑 Repository call
        const user = await this.userRepository.findByEmail(data.email);

        if (!user || user.isActive === false) { 
            throw new AppError('Invalid credentials', 401);
        }

        if (user.password) {
            const isValidPassword = await this.comparePassword(data.password, user.password);
            if (!isValidPassword) {
                throw new AppError('Invalid credentials', 401);
            }
        } else {
            throw new AppError('Please sign in using the Google button.', 401);
        }

        // 🔑 Repository call to update lastLogin
        const newTokenIssuedAt = new Date();
        await this.userRepository.update(user.id, { lastLogin: new Date(), tokenIssuedAt: newTokenIssuedAt });

        const tokens = this.generateTokens({
            id: user.id,
            email: user.email,
            role: user.role,
            isActive: user.isActive,
            isVerified: user.isVerified,
            tokenIssuedAt: Math.floor(newTokenIssuedAt.getTime() / 1000),
        });

        return { 
            // Return subset of user fields for cleaner response object
            user: {
                id: user.id,
                email: user.email,
                first_name: user.first_name,
                last_name: user.last_name,
                role: user.role,
            }, 
            tokens 
        };
    }
    
    // --- TOKEN REFRESH & PROFILE ---
    
    async refreshTokens(refreshToken: string) {
        let decoded: JWTPayload;
        try {
            decoded = this.verifyRefreshToken(refreshToken);
        } catch (err) {
            throw new AppError("Invalid or expired refresh token", 403);
        }

        // 🔑 Repository call
        const user = await this.userRepository.findById(decoded.id);

        if (!user || user.isActive === false) {
            throw new AppError("User not found or refresh token invalid", 403);
        }

        const newTokens = this.generateTokens({
            id: user.id,
            email: user.email,
            role: user.role,
            isActive: user.isActive,
            isVerified: user.isVerified,
            tokenIssuedAt: user.tokenIssuedAt.getTime() / 1000,
        });

        return newTokens;
    }

    async logout(refreshToken: string) {
        try {
            // You only verify it here if you plan to do something with the payload
            // (like adding it to a Redis blacklist)
            this.verifyRefreshToken(refreshToken);
        } catch (err) {
            // Instead of throwing an AppError 403, we just let it slide
            // because the goal is to get the user out.
            return; 
        }
    }

    async getMe(userId: number) { 
        // 🔑 Repository call
        const user = await this.userRepository.findById(userId);

        if (!user) throw new AppError("User not found", 404);
        
        // Exclude sensitive fields before returning to controller for DTO mapping
        const { password, otpCode, otpExpiresAt, ...safeUser } = user;
        
        return safeUser;
    }

    // --- OTP/PASSWORD RESET LOGIC ---

    /**
     * Helper method to generate OTP, save it to the DB, and send an email.
     */
    private async _handleOtp(email: string, template: string, subject: string) {
        // 🔑 Repository call
        const user = await this.userRepository.findByEmail(email);
        if (!user) throw new AppError("No user with that email", 404);

        const otp = Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit OTP
        const expires = new Date(Date.now() + 5 * 60 * 1000); // 5 mins

        // 🔑 Repository call to update OTP fields
        await this.userRepository.update(user.id, { 
            otpCode: otp, 
            otpExpiresAt: expires, 
            isVerified: false 
        });
        
        const userName = user.first_name || user.email;

        // 🔥 NEW: Add to background queue instead of waiting for SMTP
        await emailQueue.add('send-otp-email', {
            email: user.email,
            template,
            subject,
            user,
            extraData: { userName, otp }
        }, {
            attempts: 3, // Retry 3 times if email provider is down
            backoff: { type: 'exponential', delay: 1000 }
        });
    }

    async sendOtp(email: string) {
        await this._handleOtp(email, "sendOtp", "Your OTP Code");
    }

    async verifyOtp(email: string, otp: string) {
        // 🔑 Repository call
        const user = await this.userRepository.findByEmail(email);
        
        if (!user || user.otpCode !== otp || !user.otpExpiresAt || user.otpExpiresAt < new Date()) {
            throw new AppError("Invalid or expired OTP", 400);
        }

        // 🔑 Repository call to clear OTP and set verified
        await this.userRepository.update(user.id, { 
            otpCode: null, 
            otpExpiresAt: null, 
            isVerified: true 
        });
    }

    async forgotPassword(email: string) {
        await this._handleOtp(email, "forgotPasswordOtp", "Reset Your Password");
    }

    async resetPassword(email: string, otp: string, newPassword: string) {
        // 🔑 Repository call
        const user = await this.userRepository.findByEmail(email);

        if (!user || user.otpCode !== otp || !user.otpExpiresAt || user.otpExpiresAt < new Date()) {
            throw new AppError("Invalid or expired OTP", 400);
        }

        const hashedPassword = await this.hashPassword(newPassword);

        // 🔑 Repository call to update password, clear OTP, and revoke tokens
        await this.userRepository.update(user.id, {
            password: hashedPassword,
            otpCode: null,
            otpExpiresAt: null,
            tokenIssuedAt: new Date(), // Revoke all current tokens
        });
    }
}

// 1. Create the Dependency (The Repository instance)
const userRepository = new UserRepository();
// 2. Export the Singleton (The Service instance, with the Repository injected)
export default new AuthService(userRepository);