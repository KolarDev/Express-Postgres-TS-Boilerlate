import express, { Application, Request, Response, NextFunction, ErrorRequestHandler } from 'express';
import bodyparser from "body-parser";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import hpp from "hpp";
import compression from "compression";
import morgan from "morgan";
import { globalErrorHandler } from "./middlewares/globalErrorHandler";
import AppError from "./utils/appError";
import passport from "passport";
import cookieParser from "cookie-parser";
import "./config/passport";
import authService from './services/auth.service';

// Import Routes
import authRoutes from "./routes/auth.route";
import operationalRoutes from "./routes/operational.route";
import bookingRoutes from "./routes/booking.route";
import { config } from './config/envSchema';

const app: Application = express();

// 1. GLOBAL MIDDLEWARES

// Set trust proxy for secure cookies when behind proxies (e.g., Heroku, Render)
app.set('trust proxy', 1);

// Set security HTTP headers
app.use(helmet());

// Development logging
if (process.env.NODE_ENV === 'DEVELOPMENT') {
    app.use(morgan('dev'));
}

// Limit requests from same API (Rate Limiting)
const limiter = rateLimit({
    max: 1000, // Max 100 requests per window
    windowMs: 60 * 60 * 1000, // 1 hour window
    message: 'Too many requests from this IP, please try again in an hour!',
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
});
app.use('/api', limiter); // Only apply to API routes

// CORS configuration
app.use(cors({
  // 🟢 Instead of '*', use a function or an explicit list
  origin: (origin, callback) => {
    const allowedOrigins = [
      'http://localhost:3000', // React/Next.js default
      'http://localhost:5173', // Vite default
      'http://127.0.0.1:5173',
      'http://127.0.0.1:3000',
      config.FRONTEND_URL, // Use FRONTEND_URL from env
      'https://wacafast-frontend.vercel.app'
    ];
    
    // Allow requests with no origin (like mobile apps or curl) 
    // or check if the origin is in our allowed list
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true, // 🟢 Essential for cookies
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Set-Cookie'],
}));

app.use(cookieParser()); // Required to read req.cookies
// Body parser, reading data from body into req.body
app.use(express.json({ limit: '10kb' })); // Limit body size to prevent DOS
app.use(bodyparser.json());
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Prevent parameter pollution (e.g., ?sort=price&sort=date)
app.use(hpp({
    whitelist: ['price', 'duration', 'departureTime', 'basePrice']
}));

// Performance: GZIP compression
app.use(compression());

// Initialize Passport
app.use(passport.initialize());

// ROUTES

app.get("/", (req: Request, res: Response) => {
  res.status(200).json({
    message: "Hey there! from the sever side",
    app: "WacaFast API",
  });
});
app.get('/favicon.ico', (req, res) => res.status(204).end());

// Google OAuth Route
app.get('/api/v1/auth/google', passport.authenticate('google', { 
    scope: ['profile', 'email'], 
    session: false
}));

// GET /auth/google/callback - Google redirects here after user consent
app.get('/api/auth/google/callback', 
    passport.authenticate('google', { 
        failureRedirect: '/login/failure', // This is still fine for failure handling
        session: false // Must be set to false for JWT/Token-based authentication
    }), 
    // This custom middleware function runs ONLY on successful authentication
    (req: Request, res: Response, next: NextFunction) => {
        
        const user = req.user as any;
        
        if (!user) {
            // This is unlikely to happen here if failureRedirect is set, but good for safety
            return res.status(401).json({ status: 'fail', message: 'Google authentication failed.' });
        }

        // 3. Generate Tokens using your existing service method
        const tokens = authService.generateTokens({
            id: user.id,
            email: user.email,
            role: user.role,
            isActive: user.isActive,
            isVerified: user.isVerified,
            tokenIssuedAt: user.tokenIssuedAt.getTime() / 1000,
        });

        // 1. Set Cookie Options (Consistent with your sendTokensAndResponse utility)
        const cookieOptions = {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const,
        };

        // 2. Set the Cookies
        res.cookie('accessToken', tokens.accessToken, {
            ...cookieOptions,
            expires: new Date(Date.now() + authService.ACCESS_TOKEN_EXP_MS),
        });

        res.cookie('refreshToken', tokens.refreshToken, {
            ...cookieOptions,
            expires: new Date(Date.now() + authService.REFRESH_TOKEN_EXP_MS),
        });

        // 3. Redirect to Frontend Dashboard
        // No need to pass tokens in the URL anymore because they are in the cookies!
        const frontendUrl = process.env.NODE_ENV === 'PRODUCTION' 
            ? `${config.FRONTEND_URL}/select-ride` 
            : 'http://localhost:3000/select-ride';

        res.redirect(frontendUrl);
    }
);

app.use("/api/v1/auths", authRoutes);
app.use("/api/v1/operationals", operationalRoutes);
app.use("/api/v1/bookings", bookingRoutes);

// Handle 404
app.all(/.*/, (req, res, next) => {
  next(new AppError(`Cannot find ${req.originalUrl} on this server`, 404));
});

// Global Error Handler
app.use(globalErrorHandler as ErrorRequestHandler);

export default app;
