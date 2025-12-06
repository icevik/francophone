const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { prisma } = require('../db/prisma');

// Achievement definitions
const ACHIEVEMENTS = {
  first_conversation: {
    id: 'first_conversation',
    title: '🎤 İlk Adım',
    description: 'İlk konuşmanı tamamla',
    xpReward: 50,
    checkCondition: async (userId) => {
      const count = await prisma.conversation.count({ where: { userId } });
      return count >= 1;
    }
  },
  week_streak: {
    id: 'week_streak',
    title: '🔥 Bir Hafta',
    description: '7 gün üst üste pratik yap',
    xpReward: 100,
    checkCondition: async (userId) => {
      const progress = await prisma.userProgress.findUnique({ where: { userId } });
      return progress && progress.streak >= 7;
    }
  },
  hundred_words: {
    id: 'hundred_words',
    title: '📚 Kelime Avcısı',
    description: '100 kelime öğren',
    xpReward: 200,
    total: 100,
    checkCondition: async (userId) => {
      const progress = await prisma.userProgress.findUnique({ where: { userId } });
      return { 
        completed: progress && progress.wordsLearned >= 100,
        progress: progress ? progress.wordsLearned : 0
      };
    }
  },
  perfect_score: {
    id: 'perfect_score',
    title: '⭐ Mükemmel',
    description: 'Bir konuşmada %100 doğruluk',
    xpReward: 150,
    checkCondition: async (userId) => {
      // Check if any message has 100% confidence
      const messages = await prisma.message.findMany({
        where: {
          conversation: { userId },
          sender: 'AI'
        },
        take: 100
      });
      
      for (const msg of messages) {
        if (msg.aiResponseJson) {
          const response = typeof msg.aiResponseJson === 'string' 
            ? JSON.parse(msg.aiResponseJson) 
            : msg.aiResponseJson;
          if (response.confidenceScore >= 1.0) return true;
        }
      }
      return false;
    }
  },
  month_streak: {
    id: 'month_streak',
    title: '🏆 Kararlı',
    description: '30 gün üst üste pratik yap',
    xpReward: 500,
    total: 30,
    checkCondition: async (userId) => {
      const progress = await prisma.userProgress.findUnique({ where: { userId } });
      return {
        completed: progress && progress.streak >= 30,
        progress: progress ? progress.streak : 0
      };
    }
  },
  all_scenarios: {
    id: 'all_scenarios',
    title: '🎭 Oyuncu',
    description: 'Tüm senaryoları tamamla',
    xpReward: 300,
    total: 10,
    checkCondition: async (userId) => {
      const scenarios = await prisma.conversation.findMany({
        where: { userId },
        distinct: ['scenario'],
        select: { scenario: true }
      });
      const count = scenarios.filter(s => s.scenario).length;
      return {
        completed: count >= 10,
        progress: count
      };
    }
  },
  five_hundred_words: {
    id: 'five_hundred_words',
    title: '📖 Kelime Ustası',
    description: '500 kelime öğren',
    xpReward: 1000,
    total: 500,
    checkCondition: async (userId) => {
      const progress = await prisma.userProgress.findUnique({ where: { userId } });
      return {
        completed: progress && progress.wordsLearned >= 500,
        progress: progress ? progress.wordsLearned : 0
      };
    }
  },
  level_up_b1: {
    id: 'level_up_b1',
    title: '📈 B1 Seviyesi',
    description: 'B1 seviyesine ulaş',
    xpReward: 750,
    checkCondition: async (userId) => {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      return user && ['B1', 'B2', 'C1', 'C2'].includes(user.level);
    }
  }
};

// Get all achievements for user
router.get('/', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    
    // Get user's unlocked achievements
    const unlockedAchievements = await prisma.achievement.findMany({
      where: { userId }
    });

    // Get user progress for XP and level
    const progress = await prisma.userProgress.findUnique({
      where: { userId }
    });

    const achievements = [];
    
    // Check each achievement
    for (const [key, achievement] of Object.entries(ACHIEVEMENTS)) {
      const unlocked = unlockedAchievements.find(a => a.achievementType === key);
      
      let achievementData = {
        id: achievement.id,
        title: achievement.title,
        description: achievement.description,
        xpReward: achievement.xpReward,
        unlocked: !!unlocked,
        unlockedAt: unlocked?.unlockedAt
      };

      // Check progress for incomplete achievements
      if (!unlocked && achievement.checkCondition) {
        const result = await achievement.checkCondition(userId);
        
        if (typeof result === 'object') {
          achievementData.progress = result.progress;
          achievementData.total = achievement.total;
          
          // Auto-unlock if completed
          if (result.completed) {
            await unlockAchievement(userId, achievement.id, achievement.xpReward);
            achievementData.unlocked = true;
            achievementData.unlockedAt = new Date();
          }
        } else if (result === true) {
          // Auto-unlock
          await unlockAchievement(userId, achievement.id, achievement.xpReward);
          achievementData.unlocked = true;
          achievementData.unlockedAt = new Date();
        }
      }

      achievements.push(achievementData);
    }

    res.json({
      achievements,
      level: progress?.level || 1,
      xp: progress?.xp || 0,
      nextLevelXp: ((progress?.level || 1) * 100)
    });
  } catch (error) {
    console.error('Get achievements error:', error);
    res.status(500).json({ error: 'Failed to fetch achievements' });
  }
});

// Unlock achievement
async function unlockAchievement(userId, achievementType, xpReward) {
  try {
    // Check if already unlocked
    const existing = await prisma.achievement.findUnique({
      where: {
        userId_achievementType: {
          userId,
          achievementType
        }
      }
    });

    if (existing) return;

    // Create achievement record
    await prisma.achievement.create({
      data: {
        userId,
        achievementType,
        completed: true
      }
    });

    // Award XP
    const progress = await prisma.userProgress.findUnique({ where: { userId } });
    if (progress) {
      const newXp = progress.xp + xpReward;
      const newLevel = Math.floor(newXp / 100) + 1;
      
      await prisma.userProgress.update({
        where: { userId },
        data: {
          xp: newXp,
          level: newLevel
        }
      });
    }
  } catch (error) {
    console.error('Unlock achievement error:', error);
  }
}

// Check and unlock achievements (called after activities)
router.post('/check', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.userId;
    const unlockedCount = await checkAndUnlockAchievements(userId);
    res.json({ unlockedCount });
  } catch (error) {
    console.error('Check achievements error:', error);
    res.status(500).json({ error: 'Failed to check achievements' });
  }
});

async function checkAndUnlockAchievements(userId) {
  let count = 0;
  
  for (const [key, achievement] of Object.entries(ACHIEVEMENTS)) {
    const existing = await prisma.achievement.findUnique({
      where: {
        userId_achievementType: {
          userId,
          achievementType: key
        }
      }
    });

    if (!existing && achievement.checkCondition) {
      const result = await achievement.checkCondition(userId);
      const shouldUnlock = typeof result === 'object' ? result.completed : result;
      
      if (shouldUnlock) {
        await unlockAchievement(userId, key, achievement.xpReward);
        count++;
      }
    }
  }
  
  return count;
}

module.exports = router;
