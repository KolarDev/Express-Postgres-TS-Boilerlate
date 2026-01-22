import { Request } from 'express';
import { UserRole } from '@prisma/client';

export interface JWTPayload {
  id: number; // Changed to number to match Prisma model
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
  isActive: boolean;
  isVerified: boolean;
  tokenIssuedAt: number;
}

// Simplified registration request for a single user
export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string; 
  lastName: string;
}

// Request type for login
export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number; // Expiration of the access token in milliseconds
}