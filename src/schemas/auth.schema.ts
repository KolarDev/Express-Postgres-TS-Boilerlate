import { z } from 'zod';

export const registerSchema = z.object({
    email: z.string().email("Invalid email format."),
    password: z.string().min(8, "Password must be at least 8 characters long."),
    passwordConfirm: z.string().min(8, "Password confirmation must be at least 8 characters long."),
    firstName: z.string(),
    lastName: z.string(),
})
.refine((data) => data.password === data.passwordConfirm, {
    message: "Passwords do not match.",
    path: ["passwordConfirm"], 
})
.strict();

export const loginSchema = z.object({
    email: z.string().email("Invalid email format."),
    password: z.string().min(1, "Password is required."),
}).strict();

// Used by: sendOtp, forgotPassword
export const emailSchema = z.object({
    email: z.string().email("Invalid email format."),
}).strict();

// Used by: verifyOtp
export const verifyOtpSchema = z.object({
    email: z.string().email("Invalid email format."),
    otp: z.string().length(6, "OTP must be exactly 6 digits."),
}).strict();

// Used by: resetPassword
export const resetPasswordSchema = z.object({
    email: z.string().email("Invalid email format."),
    otp: z.string().length(6, "OTP must be exactly 6 digits."),
    // New password must meet complexity requirements
    newPassword: z.string().min(8, "New password must be at least 8 characters long."),
    // Note: You could add a confirmPassword field here and use Zod's .refine() to compare them,
    // but for simplicity, we'll assume the frontend handles password confirmation.
}).strict();