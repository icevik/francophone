const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { getWritingFeedbackPrompt } = require('../services/promptTemplates');
const OpenAI = require('openai');

const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const openai = OPENAI_API_KEY ? new OpenAI({ apiKey: OPENAI_API_KEY }) : null;

/**
 * Check and provide feedback on written text
 */
router.post('/check', authenticateToken, async (req, res) => {
  try {
    const { text, level = 'B1', topic = 'free' } = req.body;

    if (!text || text.trim().length === 0) {
      return res.status(400).json({ error: 'Text is required' });
    }

    if (!openai) {
      // Return mock feedback if no API key
      return res.json(getMockFeedback(text));
    }

    // Create level-aware prompt for writing feedback
    const prompt = getWritingFeedbackPrompt(text, level, topic);

    const completion = await openai.chat.completions.create({
      model: OPENAI_MODEL,
      messages: [
        {
          role: 'system',
          content: 'You are an expert French language teacher providing constructive feedback.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.7,
      response_format: { type: 'json_object' }
    });

    const feedback = JSON.parse(completion.choices[0].message.content);

    // Save to database
    const { prisma } = require('../db/prisma');
    await prisma.writingSubmission.create({
      data: {
        userId: req.user.userId,
        originalText: text,
        correctedText: feedback.correctedText,
        level: level,
        topic: topic,
        score: feedback.overallScore,
        feedback: feedback
      }
    }).catch(err => {
      console.log('Note: WritingSubmission model not in schema yet');
    });

    res.json(feedback);
  } catch (error) {
    console.error('Writing check error:', error);
    res.status(500).json({ error: 'Failed to check writing' });
  }
});

/**
 * Get writing history
 */
router.get('/history', authenticateToken, async (req, res) => {
  try {
    const { prisma } = require('../db/prisma');
    const submissions = await prisma.writingSubmission.findMany({
      where: { userId: req.user.userId },
      orderBy: { createdAt: 'desc' },
      take: 20
    }).catch(() => []);

    res.json(submissions);
  } catch (error) {
    console.error('Writing history error:', error);
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

function getMockFeedback(text) {
  const wordCount = text.trim().split(/\s+/).length;
  const hasBasicErrors = text.includes('à la parc') || text.includes('je suis aller');

  return {
    overallScore: hasBasicErrors ? 0.7 : 0.85,
    grammarScore: hasBasicErrors ? 0.65 : 0.9,
    vocabularyScore: 0.8,
    fluencyScore: 0.85,
    correctedText: text.replace('à la parc', 'au parc').replace('je suis aller', 'je suis allé'),
    corrections: hasBasicErrors ? [
      {
        original: 'à la parc',
        corrected: 'au parc',
        type: 'grammar',
        explanation: "'Parc' eril isimdir, 'à + le' = 'au' olur."
      }
    ] : [],
    suggestions: [
      'Daha zengin kelime dağarcığı kullanmayı deneyin',
      'Cümlelerinizi bağlaçlarla birleştirin',
      'Daha fazla sıfat ve zarf kullanın'
    ],
    vocabulary: ['bien', 'très', 'aujourd\'hui'],
    strengths: ['İyi cümle yapısı', 'Doğru fiil çekimleri'],
    areasToImprove: ['Edat kullanımı', 'Cinsiyet uyumu']
  };
}

module.exports = router;
