const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { prisma } = require('../db/prisma');
const { analyzePronunciation, analyzePronunciationHistory } = require('../services/pronunciationAnalysis');
const { analyzeGrammar, analyzeGrammarProgress } = require('../services/grammarAnalysis');

/**
 * POST /api/v1/analytics/pronunciation
 * Telaffuz analizi yap
 */
router.post('/pronunciation', authenticateToken, async (req, res) => {
  try {
    const { audioBuffer, expectedText, level, conversationId } = req.body;
    const userId = req.user.id;

    const analysis = await analyzePronunciation(audioBuffer, expectedText, level);

    // Veritabanına kaydet
    const record = await prisma.pronunciationRecord.create({
      data: {
        userId,
        conversationId: conversationId || null,
        expectedText,
        actualText: analysis.transcription,
        score: analysis.score.total,
        accuracy: analysis.accuracy,
        phoneticData: analysis.phoneticAnalysis,
        errors: analysis.phoneticAnalysis.errors,
        suggestions: analysis.suggestions
      }
    });

    res.json({
      recordId: record.id,
      analysis
    });
  } catch (error) {
    console.error('[Analytics] Pronunciation analysis error:', error);
    res.status(500).json({ error: 'Telaffuz analizi yapılamadı' });
  }
});

/**
 * GET /api/v1/analytics/pronunciation/history
 * Telaffuz geçmişi
 */
router.get('/pronunciation/history', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 20, offset = 0 } = req.query;

    const records = await prisma.pronunciationRecord.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: parseInt(limit),
      skip: parseInt(offset),
      select: {
        id: true,
        expectedText: true,
        actualText: true,
        score: true,
        accuracy: true,
        createdAt: true,
        suggestions: true
      }
    });

    const analysis = await analyzePronunciationHistory(userId, prisma);

    res.json({
      records,
      summary: analysis
    });
  } catch (error) {
    console.error('[Analytics] Pronunciation history error:', error);
    res.status(500).json({ error: 'Geçmiş yüklenemedi' });
  }
});

/**
 * POST /api/v1/analytics/grammar
 * Gramer analizi yap
 */
router.post('/grammar', authenticateToken, async (req, res) => {
  try {
    const { text, level, context, conversationId } = req.body;
    const userId = req.user.id;

    const analysis = await analyzeGrammar(text, level, context);

    // Veritabanına kaydet
    const record = await prisma.grammarRecord.create({
      data: {
        userId,
        conversationId: conversationId || null,
        text,
        level,
        score: analysis.score.total,
        errors: analysis.errors,
        corrections: analysis.corrections,
        categories: analysis.categories,
        suggestions: analysis.suggestions
      }
    });

    res.json({
      recordId: record.id,
      analysis
    });
  } catch (error) {
    console.error('[Analytics] Grammar analysis error:', error);
    res.status(500).json({ error: 'Gramer analizi yapılamadı' });
  }
});

/**
 * GET /api/v1/analytics/grammar/history
 * Gramer geçmişi
 */
router.get('/grammar/history', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 20, offset = 0 } = req.query;

    const records = await prisma.grammarRecord.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: parseInt(limit),
      skip: parseInt(offset),
      select: {
        id: true,
        text: true,
        level: true,
        score: true,
        errors: true,
        corrections: true,
        createdAt: true
      }
    });

    const analysis = await analyzeGrammarProgress(userId, prisma);

    res.json({
      records,
      summary: analysis
    });
  } catch (error) {
    console.error('[Analytics] Grammar history error:', error);
    res.status(500).json({ error: 'Geçmiş yüklenemedi' });
  }
});

/**
 * GET /api/v1/analytics/vocabulary
 * Kişisel kelime listesi
 */
router.get('/vocabulary', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { mastery, tags, search, limit = 50, offset = 0 } = req.query;

    const where = { userId };
    
    if (mastery) {
      where.mastery = { gte: parseInt(mastery) };
    }
    
    if (search) {
      where.OR = [
        { word: { contains: search, mode: 'insensitive' } },
        { translation: { contains: search, mode: 'insensitive' } }
      ];
    }

    const words = await prisma.personalVocabulary.findMany({
      where,
      orderBy: [
        { mastery: 'asc' },
        { nextReviewAt: 'asc' }
      ],
      take: parseInt(limit),
      skip: parseInt(offset)
    });

    const stats = await prisma.personalVocabulary.aggregate({
      where: { userId },
      _count: true,
      _avg: { mastery: true }
    });

    res.json({
      words,
      stats: {
        total: stats._count,
        averageMastery: Math.round(stats._avg.mastery || 0)
      }
    });
  } catch (error) {
    console.error('[Analytics] Vocabulary error:', error);
    console.error('[Analytics] Error details:', error.message, error.stack);
    res.status(500).json({ error: 'Kelime listesi yüklenemedi', details: error.message });
  }
});

/**
 * POST /api/v1/analytics/vocabulary
 * Yeni kelime ekle
 */
router.post('/vocabulary', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { word, translation, context, conversationId, pronunciation, difficulty, tags, examples } = req.body;

    const vocabulary = await prisma.personalVocabulary.upsert({
      where: {
        userId_word: { userId, word }
      },
      update: {
        timesReviewed: { increment: 1 },
        lastReviewedAt: new Date()
      },
      create: {
        userId,
        word,
        translation,
        context: context || null,
        conversationId: conversationId || null,
        pronunciation: pronunciation || null,
        difficulty: difficulty || 3,
        tags: tags || null,
        examples: examples || null,
        nextReviewAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // 1 gün sonra
      }
    });

    // Learning progress güncelle
    await updateLearningProgress(userId, { vocabularySize: 1 });

    res.json({ vocabulary });
  } catch (error) {
    console.error('[Analytics] Add vocabulary error:', error);
    res.status(500).json({ error: 'Kelime eklenemedi' });
  }
});

/**
 * PUT /api/v1/analytics/vocabulary/:id/review
 * Kelime tekrarı
 */
router.put('/vocabulary/:id/review', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const { correct } = req.body;

    const word = await prisma.personalVocabulary.findFirst({
      where: { id, userId }
    });

    if (!word) {
      return res.status(404).json({ error: 'Kelime bulunamadı' });
    }

    // SRS algoritması (basitleştirilmiş)
    let newMastery = word.mastery;
    let nextReviewDays = 1;

    if (correct) {
      newMastery = Math.min(100, word.mastery + 10);
      nextReviewDays = Math.pow(2, Math.floor(newMastery / 20)); // 1, 2, 4, 8, 16 gün
    } else {
      newMastery = Math.max(0, word.mastery - 5);
      nextReviewDays = 1;
    }

    const updated = await prisma.personalVocabulary.update({
      where: { id },
      data: {
        mastery: newMastery,
        timesReviewed: { increment: 1 },
        lastReviewedAt: new Date(),
        nextReviewAt: new Date(Date.now() + nextReviewDays * 24 * 60 * 60 * 1000)
      }
    });

    res.json({ vocabulary: updated });
  } catch (error) {
    console.error('[Analytics] Review vocabulary error:', error);
    res.status(500).json({ error: 'Tekrar kaydedilemedi' });
  }
});

/**
 * GET /api/v1/analytics/progress
 * Genel ilerleme
 */
router.get('/progress', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;

    let progress = await prisma.learningProgress.findUnique({
      where: { userId }
    });

    if (!progress) {
      progress = await prisma.learningProgress.create({
        data: { userId }
      });
    }

    // Son 30 günün istatistikleri
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    
    const recentConversations = await prisma.conversation.count({
      where: {
        userId,
        type: 'live_conversation',
        createdAt: { gte: thirtyDaysAgo }
      }
    });

    const recentPronunciation = await prisma.pronunciationRecord.aggregate({
      where: {
        userId,
        createdAt: { gte: thirtyDaysAgo }
      },
      _avg: { score: true }
    });

    const recentGrammar = await prisma.grammarRecord.aggregate({
      where: {
        userId,
        createdAt: { gte: thirtyDaysAgo }
      },
      _avg: { score: true }
    });

    const vocabularyCount = await prisma.personalVocabulary.count({
      where: { userId }
    });

    res.json({
      progress,
      recent: {
        conversations: recentConversations,
        averagePronunciation: Math.round(recentPronunciation._avg.score || 0),
        averageGrammar: Math.round(recentGrammar._avg.score || 0),
        vocabularySize: vocabularyCount
      }
    });
  } catch (error) {
    console.error('[Analytics] Progress error:', error);
    res.status(500).json({ error: 'İlerleme yüklenemedi' });
  }
});

/**
 * GET /api/v1/analytics/conversation/:id
 * Konuşma detaylı analizi
 */
router.get('/conversation/:id', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const conversation = await prisma.conversation.findFirst({
      where: { id, userId }
    });

    if (!conversation) {
      return res.status(404).json({ error: 'Konuşma bulunamadı' });
    }

    // Analytics kaydı
    let analytics = await prisma.conversationAnalytics.findUnique({
      where: { conversationId: id }
    });

    if (!analytics) {
      // İlk kez analiz ediliyor
      const pronunciationRecords = await prisma.pronunciationRecord.findMany({
        where: { conversationId: id }
      });

      const grammarRecords = await prisma.grammarRecord.findMany({
        where: { conversationId: id }
      });

      const avgPronunciation = pronunciationRecords.length > 0
        ? pronunciationRecords.reduce((sum, r) => sum + r.score, 0) / pronunciationRecords.length
        : null;

      const avgGrammar = grammarRecords.length > 0
        ? grammarRecords.reduce((sum, r) => sum + r.score, 0) / grammarRecords.length
        : null;

      const wordCount = conversation.transcript?.split(/\s+/).length || 0;

      analytics = await prisma.conversationAnalytics.create({
        data: {
          userId,
          conversationId: id,
          duration: conversation.duration || 0,
          wordCount,
          averagePronunciation: avgPronunciation,
          averageGrammar: avgGrammar,
          vocabularyLearned: 0,
          errorsCount: grammarRecords.reduce((sum, r) => sum + (r.errors?.length || 0), 0)
        }
      });
    }

    res.json({
      conversation,
      analytics
    });
  } catch (error) {
    console.error('[Analytics] Conversation analytics error:', error);
    res.status(500).json({ error: 'Analiz yüklenemedi' });
  }
});

/**
 * GET /api/v1/analytics/dashboard
 * Dashboard özet istatistikleri
 */
router.get('/dashboard', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;

    // Genel istatistikler
    const totalConversations = await prisma.conversation.count({
      where: { userId, type: 'live_conversation' }
    });

    const totalDuration = await prisma.conversation.aggregate({
      where: { userId, type: 'live_conversation' },
      _sum: { duration: true }
    });

    const vocabularySize = await prisma.personalVocabulary.count({
      where: { userId }
    });

    // Son 7 günün aktivitesi
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const weeklyConversations = await prisma.conversation.count({
      where: {
        userId,
        type: 'live_conversation',
        createdAt: { gte: sevenDaysAgo }
      }
    });

    // Ortalama skorlar
    const avgPronunciation = await prisma.pronunciationRecord.aggregate({
      where: { userId },
      _avg: { score: true }
    });

    const avgGrammar = await prisma.grammarRecord.aggregate({
      where: { userId },
      _avg: { score: true }
    });

    // Streak hesapla
    const progress = await prisma.learningProgress.findUnique({
      where: { userId }
    });

    // Günlük aktivite (son 30 gün)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const dailyActivity = await prisma.conversation.groupBy({
      by: ['createdAt'],
      where: {
        userId,
        type: 'live_conversation',
        createdAt: { gte: thirtyDaysAgo }
      },
      _count: true
    });

    res.json({
      overview: {
        totalConversations,
        totalDuration: totalDuration._sum.duration || 0,
        vocabularySize,
        weeklyConversations,
        currentStreak: progress?.currentStreak || 0
      },
      scores: {
        pronunciation: Math.round(avgPronunciation._avg.score || 0),
        grammar: Math.round(avgGrammar._avg.score || 0)
      },
      dailyActivity: dailyActivity.map(d => ({
        date: d.createdAt,
        count: d._count
      }))
    });
  } catch (error) {
    console.error('[Analytics] Dashboard error:', error);
    res.status(500).json({ error: 'Dashboard yüklenemedi' });
  }
});

/**
 * Yardımcı fonksiyon: Learning progress güncelle
 */
async function updateLearningProgress(userId, updates) {
  try {
    const progress = await prisma.learningProgress.upsert({
      where: { userId },
      update: {
        totalConversations: updates.totalConversations !== undefined 
          ? { increment: updates.totalConversations } 
          : undefined,
        totalDuration: updates.totalDuration !== undefined 
          ? { increment: updates.totalDuration } 
          : undefined,
        vocabularySize: updates.vocabularySize !== undefined 
          ? { increment: updates.vocabularySize } 
          : undefined,
        lastActivityDate: new Date(),
        updatedAt: new Date()
      },
      create: {
        userId,
        totalConversations: updates.totalConversations || 0,
        totalDuration: updates.totalDuration || 0,
        vocabularySize: updates.vocabularySize || 0
      }
    });

    return progress;
  } catch (error) {
    console.error('[Analytics] Update progress error:', error);
  }
}

module.exports = router;
