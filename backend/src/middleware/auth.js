const jwt = require('jsonwebtoken');
const { prisma } = require('../db/prisma');

const JWT_SECRET = process.env.JWT_SECRET || 'changeme';

function signToken(payload, expiresIn = '7d') {
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    // Ensure the user still exists (handles stale tokens after DB resets)
    const user = await prisma.user.findUnique({ where: { id: decoded.id } });
    if (!user) {
      return res.status(401).json({ error: 'User not found. Please log in again.' });
    }

    // Normalize req.user shape across the app
    req.user = {
      ...decoded,
      id: user.id,
      userId: user.id,
      email: user.email,
    };
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

const authenticateToken = authRequired;
module.exports = { signToken, authRequired, authenticateToken };
