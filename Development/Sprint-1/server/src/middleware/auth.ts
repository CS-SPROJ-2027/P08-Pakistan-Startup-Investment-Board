/**
 * Authentication middleware.
 * verifyToken checks the login token sent in the Authorization header.
 * requireRole only lets users with the given roles continue.
 * requireMfa makes sure an administrator logged in with an MFA code.
 */
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from './errorHandler';
import { isMfaRequired } from '../utils/mfa';

export interface TokenUser {
  id: number;
  role: string;
  mfa?: boolean;
}

// a request that has passed verifyToken
export interface AuthRequest extends Request {
  user?: TokenUser;
}

// Checks the login token and saves the user's id and role on the request
export function verifyToken(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(new AppError(401, 'Please log in first'));
  }
  try {
    const token = header.split(' ')[1];
    req.user = jwt.verify(token, process.env.JWT_SECRET as string) as TokenUser;
    next();
  } catch (err: any) {
    if (err.name === 'TokenExpiredError') {
      return next(new AppError(401, 'Your session has expired. Please log in again'));
    }
    next(new AppError(401, 'Invalid login token. Please log in again'));
  }
}

// Only lets users with one of the given roles continue
export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError(403, 'You do not have permission to do this'));
    }
    next();
  };
}

// Administrators must have logged in with an MFA code (older tokens without it are refused)
export function requireMfa(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.user && isMfaRequired(req.user.role) && !req.user.mfa) {
    return next(new AppError(401, 'Please log in again with your authenticator code'));
  }
  next();
}
