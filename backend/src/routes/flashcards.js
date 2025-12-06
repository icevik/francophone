const express = require('express');
const router = express.Router();
const { prisma } = require('../db/prisma');
const { calculateNextReview, getCardsForReview, getStudyStats } = require('../services/srs');
const { authenticateToken } = require('../middleware/auth');
const { generateSpeech } = require('../services/openai');
const path = require('path');
const fs = require('fs');

// GET /api/v1/flashcards - Get user's flashcards with filtering
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { filter = 'all', deck, search, includeArchived } = req.query;
    const userId = req.user.userId;

    let whereClause = { userId };

    if (filter === 'due') {
      whereClause.nextReviewAt = { lte: new Date() };
    } else if (filter === 'new') {
      whereClause.srsLevel = 0;
    } else if (filter === 'mastered') {
      whereClause.srsLevel = { gte: 5 };
    }

    if (deck && deck !== 'all') {
      whereClause.deck = deck;
    }

    if (search) {
      whereClause.OR = [
        { wordFrench: { contains: search, mode: 'insensitive' } },
        { wordTurkish: { contains: search, mode: 'insensitive' } }
      ];
    }

    if (!includeArchived) {
      whereClause.archived = false;
    }

    const flashcards = await prisma.flashcard.findMany({
      where: whereClause,
      orderBy: { nextReviewAt: 'asc' }
    });

// Generate Turkish-style pronunciation for a card (no DB write, returns string)
router.post('/:id/pronunciation', authenticateToken, async (req, res) => {
  try {
    const card = await prisma.flashcard.findFirst({
      where: { id: req.params.id, userId: req.user.userId }
    });
    if (!card) return res.status(404).json({ error: 'Not found' });

    const OpenAI = require('openai');
    const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;
    if (!openai) return res.status(503).json({ error: 'AI service not configured' });

    const prompt = `Fransızca kelimenin Türkçe harflerle nasıl okunacağını yaz. Sadece okunuşu ver, ek açıklama verme.\nKelime: ${card.wordFrench}`;

    const completion = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'Sen bir fonetik yardımcı asistansın. Verilen Fransızca kelimenin Türkçe okunuşunu sade biçimde yazarsın.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.2
    });

    const pronunciationTr = completion.choices[0]?.message?.content?.trim() || '';
    res.json({ pronunciationTr });
  } catch (e) {
    console.error('Pronunciation error:', e);
    res.status(500).json({ error: 'Failed to generate pronunciation' });
  }
});

    res.json(flashcards);
  } catch (error) {
    console.error('Get flashcards error:', error);
    res.status(500).json({ error: 'Failed to fetch flashcards' });
  }
});

// Create a flashcard
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { wordFrench, wordTurkish, exampleSentence, audioUrl, deck, ipa, pos, tags, imageUrl, synonyms, antonyms, notes } = req.body;
    const card = await prisma.flashcard.create({
      data: { 
        userId: req.user.userId,
        wordFrench,
        wordTurkish,
        exampleSentence,
        audioUrl,
        deck: deck || 'default',
        nextReviewAt: new Date(),
        ipa: ipa || null,
        pos: pos || null,
        tags: tags || undefined,
        imageUrl: imageUrl || null,
        synonyms: synonyms || undefined,
        antonyms: antonyms || undefined,
        notes: notes || null
      },
    });
    res.json({ flashcard: card });
  } catch (e) {
    console.error('Create flashcard error:', e);
    res.status(500).json({ error: 'Failed to create flashcard' });
  }
});

// POST /api/v1/flashcards/:id/review - Update card after review (SRS)
router.post('/:id/review', authenticateToken, async (req, res) => {
  try {
    const { known } = req.body;
    const cardId = req.params.id;

    // Get current card
    const card = await prisma.flashcard.findFirst({
      where: { 
        id: cardId,
        userId: req.user.userId 
      }
    });

    if (!card) {
      return res.status(404).json({ error: 'Flashcard not found' });
    }

    // Calculate next review using SRS algorithm
    const { newLevel, nextReviewDate } = calculateNextReview(card.srsLevel, known);

    // Update card
    const updatedCard = await prisma.flashcard.update({
      where: { id: cardId },
      data: {
        srsLevel: newLevel,
        nextReviewAt: nextReviewDate
      }
    });

    // Log review for analytics
    await prisma.reviewLog.create({
      data: {
        userId: req.user.userId,
        cardId,
        known: !!known,
      }
    }).catch(() => {});

    // Update user progress snapshot (wordsLearned, xp, streak/lastActivityDate)
    try {
      const becameMastered = card.srsLevel < 5 && newLevel >= 5;
      const today = new Date();
      await prisma.userProgress.upsert({
        where: { userId: req.user.userId },
        update: {
          wordsLearned: { increment: becameMastered ? 1 : 0 },
          xp: { increment: known ? 10 : 2 },
          lastActivityDate: today,
        },
        create: {
          userId: req.user.userId,
          wordsLearned: becameMastered ? 1 : 0,
          xp: known ? 10 : 2,
          streak: 1,
          totalPracticeTime: 0,
          level: 1,
          lastActivityDate: today,
        }
      });
    } catch (e) {
      console.warn('UserProgress update failed:', e.message);
    }

    res.json(updatedCard);
  } catch (error) {
    console.error('Review flashcard error:', error);
    res.status(500).json({ error: 'Failed to update flashcard' });
  }
});

// GET /api/v1/flashcards/stats - Get study statistics
router.get('/stats', authenticateToken, async (req, res) => {
  try {
    const cards = await prisma.flashcard.findMany({
      where: { userId: req.user.userId }
    });

    const stats = getStudyStats(cards);
    
    // Add deck breakdown
    const deckStats = {};
    cards.forEach(card => {
      if (!deckStats[card.deck]) {
        deckStats[card.deck] = { total: 0, new: 0, learning: 0, mastered: 0 };
      }
      deckStats[card.deck].total++;
      if (card.srsLevel === 0) deckStats[card.deck].new++;
      else if (card.srsLevel < 5) deckStats[card.deck].learning++;
      else deckStats[card.deck].mastered++;
    });

    // Due count
    const dueCount = cards.filter(c => c.nextReviewAt && c.nextReviewAt <= new Date()).length;

    // Last 7 days activity from ReviewLog
    const since = new Date();
    since.setDate(since.getDate() - 6);
    const logs = await prisma.reviewLog.findMany({
      where: { userId: req.user.userId, reviewedAt: { gte: since } },
      orderBy: { reviewedAt: 'asc' }
    });
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const key = d.toISOString().slice(0, 10);
      return { date: key, count: 0 };
    });
    logs.forEach(l => {
      const key = l.reviewedAt.toISOString().slice(0, 10);
      const slot = last7Days.find(x => x.date === key);
      if (slot) slot.count += 1;
    });
    const todayKey = new Date().toISOString().slice(0, 10);
    const todayReviews = last7Days.find(x => x.date === todayKey)?.count || 0;

    // Map to frontend-expected keys while keeping original for compatibility
    const mapped = {
      total: stats.total,
      // original keys from getStudyStats
      new: stats.new,
      learning: stats.learning,
      mature: stats.mature,
      due: stats.due,
      // frontend-expected keys
      newCount: stats.new,
      learningCount: stats.learning,
      masteredCount: stats.mature,
    };

    res.json({ ...mapped, deckStats, dueCount, last7Days, todayReviews });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
});

// Update flashcard
router.patch('/:id', authenticateToken, async (req, res) => {
  try {
    const { wordFrench, wordTurkish, exampleSentence, deck, isFavorite, ipa, pos, tags, imageUrl, synonyms, antonyms, notes, archived } = req.body;
    const existing = await prisma.flashcard.findFirst({ 
      where: { id: req.params.id, userId: req.user.userId } 
    });
    if (!existing) return res.status(404).json({ error: 'Not found' });
    
    const updateData = {};
    if (wordFrench !== undefined) updateData.wordFrench = wordFrench;
    if (wordTurkish !== undefined) updateData.wordTurkish = wordTurkish;
    if (exampleSentence !== undefined) updateData.exampleSentence = exampleSentence;
    if (deck !== undefined) updateData.deck = deck;
    if (isFavorite !== undefined) updateData.isFavorite = !!isFavorite;
    if (ipa !== undefined) updateData.ipa = ipa;
    if (pos !== undefined) updateData.pos = pos;
    if (tags !== undefined) updateData.tags = tags;
    if (imageUrl !== undefined) updateData.imageUrl = imageUrl;
    if (synonyms !== undefined) updateData.synonyms = synonyms;
    if (antonyms !== undefined) updateData.antonyms = antonyms;
    if (notes !== undefined) updateData.notes = notes;
    if (archived !== undefined) updateData.archived = !!archived;
    
    const updated = await prisma.flashcard.update({
      where: { id: existing.id },
      data: updateData
    });
    res.json(updated);
  } catch (e) {
    res.status(500).json({ error: 'Failed to update flashcard' });
  }
});

// Delete
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const existing = await prisma.flashcard.findFirst({ 
      where: { id: req.params.id, userId: req.user.userId } 
    });
    if (!existing) return res.status(404).json({ error: 'Not found' });
    await prisma.flashcard.delete({ where: { id: existing.id } });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete flashcard' });
  }
});

// Get all unique decks for user
router.get('/decks', authenticateToken, async (req, res) => {
  try {
    const cards = await prisma.flashcard.findMany({
      where: { userId: req.user.userId },
      select: { deck: true }
    });
    const decks = [...new Set(cards.map(c => c.deck))];
    res.json({ decks });
  } catch (e) {
    res.status(500).json({ error: 'Failed to fetch decks' });
  }
});

// Generate TTS for a card (stores mp3 and updates audioUrl)
router.post('/:id/tts', authenticateToken, async (req, res) => {
  try {
    const card = await prisma.flashcard.findFirst({
      where: { id: req.params.id, userId: req.user.userId }
    });
    if (!card) return res.status(404).json({ error: 'Not found' });

    const text = card.wordFrench;
    const audioBuffer = await generateSpeech(text, 'alloy');
    if (!audioBuffer) return res.status(500).json({ error: 'TTS failed' });

    const storageAudio = path.join(__dirname, '..', '..', 'storage', 'audio');
    try { fs.mkdirSync(storageAudio, { recursive: true }); } catch (_) {}
    const filename = `${Date.now()}-${card.id}.mp3`;
    const filePath = path.join(storageAudio, filename);
    fs.writeFileSync(filePath, audioBuffer);

    const updated = await prisma.flashcard.update({
      where: { id: card.id },
      data: { audioUrl: `/media/audio/${filename}` }
    });
    res.json({ flashcard: updated });
  } catch (e) {
    console.error('TTS error:', e);
    res.status(500).json({ error: 'Failed to generate TTS' });
  }
});

// Bulk import CSV (simple CSV: wordFrench,wordTurkish,exampleSentence,deck)
router.post('/import', authenticateToken, async (req, res) => {
  try {
    const { csvText } = req.body;
    if (!csvText || typeof csvText !== 'string') return res.status(400).json({ error: 'csvText required' });
    const lines = csvText.split(/\r?\n/).filter(Boolean);
    const created = [];
    for (const line of lines) {
      const [wordFrench, wordTurkish, exampleSentence = '', deck = 'default'] = line.split(',').map(s => s?.trim());
      if (!wordFrench || !wordTurkish) continue;
      const card = await prisma.flashcard.create({
        data: {
          userId: req.user.userId,
          wordFrench,
          wordTurkish,
          exampleSentence,
          deck,
          nextReviewAt: new Date()
        }
      });
      created.push(card);
    }
    res.json({ createdCount: created.length, items: created });
  } catch (e) {
    console.error('Import error:', e);
    res.status(500).json({ error: 'Failed to import CSV' });
  }
});

// Archive/unarchive a whole deck
router.post('/archive-deck', authenticateToken, async (req, res) => {
  try {
    const { deck, archived = true } = req.body;
    if (!deck) return res.status(400).json({ error: 'deck required' });
    const result = await prisma.flashcard.updateMany({
      where: { userId: req.user.userId, deck },
      data: { archived: !!archived }
    });
    res.json({ updated: result.count });
  } catch (e) {
    console.error('Archive deck error:', e);
    res.status(500).json({ error: 'Failed to archive deck' });
  }
});

// AI-powered deck generation
router.post('/generate-deck', authenticateToken, async (req, res) => {
  try {
    const { topic, count = 20 } = req.body;
    if (!topic) return res.status(400).json({ error: 'topic required' });

    const trimmedTopic = String(topic).trim();
    // Require at least two words to avoid meaningless single-token topics
    if (!/\S+\s+\S+/.test(trimmedTopic)) {
      return res.status(400).json({ error: 'Konu en az iki kelimeden oluşmalıdır' });
    }

    const OpenAI = require('openai');
    const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;
    
    if (!openai) {
      return res.status(503).json({ error: 'AI service not configured' });
    }

    const prompt = `Generate ${count} French vocabulary flashcards about "${trimmedTopic}". 
Return a JSON array with this exact structure:
[
  {
    "wordFrench": "French word",
    "wordTurkish": "Turkish translation",
    "exampleSentence": "Example sentence in French",
    "ipa": "IPA pronunciation",
    "pos": "part of speech (nom/verbe/adjectif/etc)"
  }
]

Make sure the words are useful, practical, and appropriate for language learners.`;

    const completion = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are a French language teacher creating vocabulary flashcards.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.7,
      response_format: { type: 'json_object' }
    });

    const responseText = completion.choices[0].message.content;
    const parsed = JSON.parse(responseText);
    const cards = Array.isArray(parsed) ? parsed : (parsed.cards || parsed.flashcards || []);

    if (!cards.length) {
      return res.status(500).json({ error: 'Failed to generate cards' });
    }

    // Create flashcards in database
    const created = [];
    for (const card of cards.slice(0, count)) {
      const flashcard = await prisma.flashcard.create({
        data: {
          userId: req.user.userId,
          wordFrench: card.wordFrench,
          wordTurkish: card.wordTurkish,
          exampleSentence: card.exampleSentence || '',
          deck: trimmedTopic,
          ipa: card.ipa || null,
          pos: card.pos || null,
          nextReviewAt: new Date()
        }
      });
      created.push(flashcard);
    }

    res.json({ deck: trimmedTopic, count: created.length, cards: created });
  } catch (e) {
    console.error('Generate deck error:', e);
    res.status(500).json({ error: 'Failed to generate deck: ' + e.message });
  }
});

module.exports = router;
