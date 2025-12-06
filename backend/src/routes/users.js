const express = require('express');
const { prisma } = require('../db/prisma');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

// List users (basic, paginated)
router.get('/', async (req, res) => {
  const page = parseInt(req.query.page || '1', 10);
  const pageSize = Math.min(parseInt(req.query.pageSize || '20', 10), 100);
  const skip = (page - 1) * pageSize;
  try {
    const [items, total] = await Promise.all([
      prisma.user.findMany({ skip, take: pageSize, select: { id: true, email: true, name: true, level: true, createdAt: true } }),
      prisma.user.count(),
    ]);
    res.json({ items, page, pageSize, total });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to list users' });
  }
});

// Get current user (auth)
router.get('/me', authRequired, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.userId }, select: { id: true, email: true, name: true, level: true, createdAt: true, updatedAt: true } });
    if (!user) return res.status(404).json({ error: 'Not found' });
    res.json({ user });
  } catch (e) {
    res.status(500).json({ error: 'Failed to get current user' });
  }
});

// Update current user profile (auth)
router.put('/me', authRequired, async (req, res) => {
  try {
    const { name, level } = req.body || {};
    const updateData = {};
    
    if (name !== undefined && name.trim()) {
      updateData.name = name.trim();
    }
    
    if (level !== undefined) {
      const allowed = ['A1','A2','B1','B2','C1','C2'];
      if (!allowed.includes(level)) return res.status(400).json({ error: 'Invalid level' });
      updateData.level = level;
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    const user = await prisma.user.update({ 
      where: { id: req.user.userId }, 
      data: updateData 
    });

    // Sync numeric progress level if level changed
    if (updateData.level) {
      try {
        const map = { A1:1, A2:2, B1:3, B2:4, C1:5, C2:6 };
        await prisma.userProgress.upsert({
          where: { userId: req.user.userId },
          update: { level: map[updateData.level] },
          create: { userId: req.user.userId, level: map[updateData.level] }
        });
      } catch(_) {}
    }

    res.json({ user: { id: user.id, email: user.email, name: user.name, level: user.level } });
  } catch (e) {
    console.error('Failed to update user:', e);
    res.status(500).json({ error: 'Failed to update user' });
  }
});

// Update current user's level (auth) - kept for backward compatibility
router.put('/me/level', authRequired, async (req, res) => {
  try {
    const { level } = req.body || {};
    const allowed = ['A1','A2','B1','B2','C1','C2'];
    if (!allowed.includes(level)) return res.status(400).json({ error: 'Invalid level' });

    const user = await prisma.user.update({ where: { id: req.user.userId }, data: { level } });

    // Optionally sync numeric progress level
    try {
      const map = { A1:1, A2:2, B1:3, B2:4, C1:5, C2:6 };
      await prisma.userProgress.upsert({
        where: { userId: req.user.userId },
        update: { level: map[level] },
        create: { userId: req.user.userId, level: map[level] }
      });
    } catch(_) {}

    res.json({ user: { id: user.id, email: user.email, name: user.name, level: user.level } });
  } catch (e) {
    res.status(500).json({ error: 'Failed to update level' });
  }
});

// Get user by id
router.get('/:id', async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, email: true, name: true, level: true } });
    if (!user) return res.status(404).json({ error: 'Not found' });
    res.json({ user });
  } catch (e) {
    res.status(500).json({ error: 'Failed to get user' });
  }
});

// Update user (name, level)
router.put('/:id', async (req, res) => {
  const { name, level } = req.body || {};
  try {
    const user = await prisma.user.update({ where: { id: req.params.id }, data: { name, level } });
    res.json({ user: { id: user.id, email: user.email, name: user.name, level: user.level } });
  } catch (e) {
    res.status(500).json({ error: 'Failed to update user' });
  }
});

// Delete user
router.delete('/:id', async (req, res) => {
  try {
    await prisma.user.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

module.exports = router;
