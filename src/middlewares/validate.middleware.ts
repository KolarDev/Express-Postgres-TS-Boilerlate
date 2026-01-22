import { Request, Response, NextFunction } from 'express';
import { ZodError, ZodType } from 'zod'; 
import AppError from '../utils/appError';

// Use ZodType for schema typing
export const validate = (schema: ZodType) => 
    (req: Request, res: Response, next: NextFunction) => {
        try {
            schema.parse(req.body);
            next();
        } catch (error: unknown) { 
            
            // 1. Check if the error is a ZodError
            if (error instanceof ZodError) {
                
                // 2. Safely access the first error's message.
                // We rely on Zod to populate the errors array, but we check for it.
                // We use optional chaining (?) just in case, though the length check is implicit.
                const firstError = error.issues[0];

                const errorMessage = firstError?.message || 'Invalid data structure provided.';
                const path = firstError?.path.join('.') || 'body';

                // 3. Construct the message and return AppError
                return next(
                    new AppError(
                        `Validation Failed on field '${path}': ${errorMessage}`, 
                        400
                    )
                );
            }
            
            // 4. If it's not a ZodError, pass the original error to the global handler
            return next(error);
        }
    };