const jwt = require('jsonwebtoken');

// Two ways in, both for the same single admin:
//   1. This app's own login (POST /api/auth/login) — a JWT signed with JWT_SECRET.
//   2. A Firebase ID token from the bartdev hidden-admin workspace (the Media tab).
//      Accepted only when FIREBASE_PROJECT_ID and FIREBASE_ADMIN_UID are set, and
//      only for that one UID.
let firebaseAuth = null;
const getFirebaseAuth = () => {
  if (firebaseAuth) return firebaseAuth;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId || !process.env.FIREBASE_ADMIN_UID) return null;
  const admin = require('firebase-admin');
  // Verifying ID tokens needs only the project ID (Google's public signing
  // certificates are fetched automatically) — no service account required.
  const app = admin.apps.find((a) => a.name === 'bartdev')
    || admin.initializeApp({ projectId }, 'bartdev');
  firebaseAuth = app.auth();
  return firebaseAuth;
};

module.exports = async (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No token provided' });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || 'secret');
    return next();
  } catch {
    // Not one of ours — try Firebase below.
  }

  const fbAuth = getFirebaseAuth();
  if (fbAuth) {
    try {
      const decoded = await fbAuth.verifyIdToken(token);
      if (decoded.uid === process.env.FIREBASE_ADMIN_UID) {
        req.user = { id: decoded.uid, username: decoded.email || 'admin', via: 'firebase' };
        return next();
      }
    } catch {
      // fall through
    }
  }

  res.status(401).json({ error: 'Invalid token' });
};
