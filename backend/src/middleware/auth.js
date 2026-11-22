import { verifyToken } from '../utils/security.js';

/**
 * Middleware that requires a valid JWT token.
 * Populates req.user with { id, email, name }.
 */
export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Please sign in to access your browser data.'
    });
  }

  const token = authHeader.substring(7).trim();
  try {
    const payload = verifyToken(token);
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: err.message || 'Invalid or expired session token. Please sign in again.'
    });
  }
}

/**
 * Optional authentication: if token is present, populates req.user.
 * If not present, proceeds without blocking.
 */
export function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim();
    try {
      req.user = verifyToken(token);
    } catch {
      req.user = null;
    }
  } else {
    req.user = null;
  }
  next();
}
