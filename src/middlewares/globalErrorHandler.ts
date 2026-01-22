import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import AppError from "../utils/appError";

/**
 * Handlers for specific error types to transform them into AppErrors
 */

const handleZodError = (err: ZodError) => {
  const issues = err.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
  const message = `Invalid input data. ${issues.join(" | ")}`;
  return new AppError(message, 400);
};

const handlePrismaError = (err: Prisma.PrismaClientKnownRequestError) => {
  switch (err.code) {
    case "P2002": // Unique constraint violation
      const field = (err.meta?.target as string[])?.join(", ") || "field";
      return new AppError(`Duplicate value for ${field}. Please use another value.`, 409);
    case "P2025": // Record not found
      return new AppError(err.message || "Record not found.", 404);
    case "P2003": // Foreign key constraint failed
      return new AppError("Invalid reference ID. The related record does not exist.", 400);
    default:
      return new AppError(`Database error: ${err.message}`, 500);
  }
};

const handleJWTError = () => new AppError("Invalid token. Please log in again.", 401);

const handleJWTExpiredError = () => new AppError("Your token has expired. Please log in again.", 401);

/**
 * Main Global Error Handler Middleware
 */
export const globalErrorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (res.headersSent) {
    return next(err);
  }

  // Fallback values
  let error = { ...err };
  error.message = err.message;
  error.statusCode = err.statusCode || 500;
  error.status = err.status || "error";

  // 1. Log error for developers
  if (process.env.NODE_ENV === "DEVELOPMENT") {
    console.error("❌ Global Error:", err);
  }

  // 2. Identify and Translate Library Errors
  if (err instanceof ZodError) error = handleZodError(err);
  if (err instanceof Prisma.PrismaClientKnownRequestError) error = handlePrismaError(err);
  if (err.name === "JsonWebTokenError") error = handleJWTError();
  if (err.name === "TokenExpiredError") error = handleJWTExpiredError();

  // 3. Send Response
  sendError(error, res);
};

const sendError = (err: any, res: Response) => {
  // Operational, trusted error: send message to client
  if (err.isOperational || err instanceof AppError || err.statusCode < 500) {
    res.status(err.statusCode || 400).json({
      status: err.status || "fail",
      message: err.message,
    });
  } 
  // Programming or other unknown error: don't leak error details
  else {
    res.status(500).json({
      status: "error",
      message: "Something went very wrong!",
    });
  }
};