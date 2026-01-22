import { Request, Response, NextFunction } from 'express';
import AppError from '../utils/appError';

// --- Helper: Get ID from Request Params ---
export const getId = (req: Request): number => {
    const id = parseInt(req.params.id!);
    if (isNaN(id)) {
        throw new AppError('Invalid ID format.', 400);
    }
    return id;
};