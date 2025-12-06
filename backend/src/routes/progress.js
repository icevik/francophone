const express = require('express');
const { prisma } = require('../db/prisma');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// Get current user's progress with stats
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    
    let progress = await prisma.userProgress.findUnique({ 
      where: { userId },
      include: { user: { select: { level: true, name: true } } }
    });
    
    if (!progress) {
      progress = await prisma.userProgress.create({ 
        data: { userId },
        include: { user: { select: { level: true, name: true } } }
      });
    }

    // Get conversation count
    const conversationsCount = await prisma.conversation.count({ where: { userId } });

    // Align words learned with actual vocabulary entries
    const vocabularyCount = await prisma.personalVocabulary.count({ where: { userId } });

    res.json({
      ...progress,
      conversationsCount,
      // override wordsLearned with real count to keep UI consistent with 'Kelime Listem'
      wordsLearned: vocabularyCount
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to get progress' });
  }
});

// Get or create user progress (legacy)
router.get('/', authenticateToken, async (req, res) => {
  try {
    let up = await prisma.userProgress.findUnique({ where: { userId: req.user.userId } });
    if (!up) {
      up = await prisma.userProgress.create({ data: { userId: req.user.userId } });
    }
    res.json({ progress: up });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to get progress' });
  }
});

// Increment fields e.g., wordsLearned, streak, totalPracticeTime, xp
router.post('/increment', authenticateToken, async (req, res) => {
  const { wordsLearned = 0, streak = 0, totalPracticeTime = 0, xp = 0 } = req.body || {};
  try {
    const userId = req.user.userId;
    let up = await prisma.userProgress.findUnique({ where: { userId } });
    if (!up) {
      up = await prisma.userProgress.create({ data: { userId } });
    }
    
    const newXp = up.xp + (Number(xp) || 0);
    const newLevel = Math.floor(newXp / 100) + 1; // Simple level calculation
    
    const updated = await prisma.userProgress.update({
      where: { id: up.id },
      data: {
        wordsLearned: { increment: Number(wordsLearned) || 0 },
        streak: { increment: Number(streak) || 0 },
        totalPracticeTime: { increment: Number(totalPracticeTime) || 0 },
        xp: newXp,
        level: newLevel,
        lastActivityDate: new Date()
      },
    });
    res.json({ progress: updated });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update progress' });
  }
});

// Update streak (called daily)
router.post('/update-streak', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    let up = await prisma.userProgress.findUnique({ where: { userId } });
    
    if (!up) {
      up = await prisma.userProgress.create({ data: { userId } });
    }

    const today = new Date();
    const lastActivity = up.lastActivityDate ? new Date(up.lastActivityDate) : null;
    
    let newStreak = up.streak;
    
    if (lastActivity) {
      const daysDiff = Math.floor((today - lastActivity) / (1000 * 60 * 60 * 24));
      
      if (daysDiff === 0) {
        // Same day, no change
      } else if (daysDiff === 1) {
        // Consecutive day, increment
        newStreak += 1;
      } else {
        // Streak broken, reset
        newStreak = 1;
      }
    } else {
      newStreak = 1;
    }

    const updated = await prisma.userProgress.update({
      where: { id: up.id },
      data: {
        streak: newStreak,
        lastActivityDate: today
      }
    });

    res.json({ progress: updated });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update streak' });
  }
});

module.exports = router;
