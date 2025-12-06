const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { 
  PREDEFINED_SCENARIOS, 
  LEVEL_INSTRUCTIONS,
  generateConversationSummary 
} = require('../services/geminiLive');
const { prisma } = require('../db/prisma');

/**
 * GET /api/v1/live-conversation/scenarios
 * Hazır senaryoları getir
 */
router.get('/scenarios', authenticateToken, async (req, res) => {
  try {
    res.json({
      scenarios: Object.entries(PREDEFINED_SCENARIOS).map(([key, value]) => ({
        id: key,
        ...value
      }))
    });
  } catch (error) {
    console.error('[liveConversation] Error fetching scenarios:', error);
    res.status(500).json({ error: 'Senaryolar yüklenirken hata oluştu' });
  }
});

/**
 * GET /api/v1/live-conversation/levels
 * Seviye bilgilerini getir
 */
router.get('/levels', authenticateToken, async (req, res) => {
  try {
    res.json({
      levels: Object.entries(LEVEL_INSTRUCTIONS).map(([key, value]) => ({
        code: key,
        ...value
      }))
    });
  } catch (error) {
    console.error('[liveConversation] Error fetching levels:', error);
    res.status(500).json({ error: 'Seviyeler yüklenirken hata oluştu' });
  }
});

/**
 * POST /api/v1/live-conversation/session
 * Yeni canlı konuşma oturumu başlat
 */
router.post('/session', authenticateToken, async (req, res) => {
  try {
    const { scenario, customTopic, level } = req.body;
    const userId = req.user.id;

    // Veritabanında konuşma kaydı oluştur
    const conversation = await prisma.conversation.create({
      data: {
        userId,
        title: scenario ? `${scenario} - Canlı Konuşma` : 'Canlı Konuşma',
        scenario: scenario || 'custom',
        customTopic: customTopic || null,
        level: level || 'B1',
        type: 'live_conversation',
        status: 'active'
      }
    });

    res.json({
      sessionId: conversation.id,
      message: 'Canlı konuşma oturumu başlatıldı'
    });
  } catch (error) {
    console.error('[liveConversation] Error creating session:', error);
    res.status(500).json({ error: 'Oturum oluşturulurken hata oluştu' });
  }
});

/**
 * POST /api/v1/live-conversation/session/:sessionId/end
 * Canlı konuşma oturumunu sonlandır ve özet oluştur
 */
router.post('/session/:sessionId/end', authenticateToken, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { transcript, duration, keyWords, corrections } = req.body;
    const userId = req.user.id;

    // Konuşmayı güncelle
    const conversation = await prisma.conversation.update({
      where: { id: sessionId },
      data: {
        status: 'completed',
        transcript: transcript || '',
        duration: duration || 0,
        metadata: {
          keyWords: keyWords || [],
          corrections: corrections || [],
          completedAt: new Date().toISOString()
        }
      }
    });

    // Özet oluştur
    const summary = generateConversationSummary(
      transcript || '', 
      duration || 0, 
      conversation.level
    );

    res.json({
      message: 'Konuşma sonlandırıldı',
      summary: {
        ...summary,
        keyWords: keyWords || [],
        corrections: corrections || []
      }
    });
  } catch (error) {
    console.error('[liveConversation] Error ending session:', error);
    res.status(500).json({ error: 'Oturum sonlandırılırken hata oluştu' });
  }
});

/**
 * GET /api/v1/live-conversation/history
 * Kullanıcının geçmiş canlı konuşmalarını getir
 */
router.get('/history', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 10, offset = 0 } = req.query;

    const conversations = await prisma.conversation.findMany({
      where: {
        userId,
        type: 'live_conversation'
      },
      orderBy: { createdAt: 'desc' },
      take: parseInt(limit),
      skip: parseInt(offset),
      select: {
        id: true,
        scenario: true,
        customTopic: true,
        level: true,
        duration: true,
        status: true,
        createdAt: true,
        metadata: true
      }
    });

    res.json({ conversations });
  } catch (error) {
    console.error('[liveConversation] Error fetching history:', error);
    res.status(500).json({ error: 'Geçmiş yüklenirken hata oluştu' });
  }
});

module.exports = router;
