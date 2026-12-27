import jwt from 'jsonwebtoken';
import jwksClient from 'jwks-rsa';
import { config } from '../config.js';

const client = jwksClient({
  jwksUri: 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
});

function getKey(header, callback) {
  client.getSigningKey(header.kid, (err, key) => (err ? callback(err) : callback(null, key.getPublicKey())));
}

/** Checks a Firebase ID token's signature, audience, issuer and expiry. */
export function verifyFirebaseToken(token) {
  return new Promise((resolve, reject) => {
    jwt.verify(token, getKey, {
      audience: config.firebaseProjectId,
      issuer: `https://securetoken.google.com/${config.firebaseProjectId}`,
      algorithms: ['RS256']
    }, (err, decoded) => (err ? reject(err) : resolve(decoded)));
  });
}

/**
 * Sets req.user from the signed token. This is the ONLY source of identity:
 * handlers must use req.user.uid and never a user id sent by the client.
 */
export const authenticate = (verify = verifyFirebaseToken) => async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ message: 'Please sign in' });
  let claims;
  try {
    claims = await verify(token);
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
  }
  if (claims.email_verified !== true) {
    return res.status(403).json({ message: 'Please verify your email address first' });
  }
  req.user = { uid: claims.user_id || claims.sub, email: claims.email };
  next();
};

/**
 * router.param() guard for routes with a user id in the path. It has to be a
 * param callback: app.use() middleware runs before the route is matched, when
 * req.params is still empty.
 */
export const requireOwnId = (req, res, next, id) =>
  id === req.user.uid ? next() : res.status(403).json({ message: 'Forbidden' });

export const requireAdmin = (req, res, next) =>
  req.user.email === config.adminEmail ? next() : res.status(403).json({ message: 'Forbidden' });
