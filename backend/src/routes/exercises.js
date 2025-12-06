const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { getExerciseGenerationPrompt } = require('../services/promptTemplates');
const OpenAI = require('openai');

const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const openai = OPENAI_API_KEY ? new OpenAI({ apiKey: OPENAI_API_KEY }) : null;

/**
 * Meta for Exercises wizard (level, exercise types, recommended topics placeholder)
 */
router.get('/meta', authenticateToken, async (req, res) => {
  try {
    const { prisma } = require('../db/prisma');
    const user = await prisma.user.findUnique({ where: { id: req.user.userId }, select: { level: true } });
    const level = (user?.level || 'A1').toUpperCase();
    const exerciseTypes = ['fill_blank', 'multiple_choice', 'translation', 'conjugation'];
    // Placeholder recommended topics until Topic/UserTopicStat implemented
    const recommendedTopics = [];
    res.json({ level, exerciseTypes, recommendedTopics });
  } catch (e) {
    console.error('Exercises meta error:', e);
    res.status(500).json({ error: 'Failed to load exercises meta' });
  }
});

/**
 * Generate personalized exercises based on user's mistakes and level
 */
router.get('/generate', authenticateToken, async (req, res) => {
  try {
    const { type = 'fill_blank', types, topics, knownMode, count = 5, scenario, level: levelOverride } = req.query;
    const userId = req.user.userId;

    // Get user's recent mistakes and vocabulary
    const { prisma } = require('../db/prisma');
    const recentMessages = await prisma.message.findMany({
      where: {
        conversation: {
          userId: userId
        }
      },
      orderBy: { timestamp: 'desc' },
      take: 20
    });

    // Extract common mistakes
    const mistakes = [];
    const vocabulary = [];

    recentMessages.forEach(msg => {
      if (msg.aiResponseJson) {
        const response = typeof msg.aiResponseJson === 'string' 
          ? JSON.parse(msg.aiResponseJson) 
          : msg.aiResponseJson;

        if (response.corrections) {
          mistakes.push(...response.corrections);
        }
        if (response.newVocabulary) {
          vocabulary.push(...response.newVocabulary);
        }
      }
    });

    // Determine user level (A1..C2)
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { level: true } });
    const level = (levelOverride || user?.level || 'A1').toUpperCase();

    // Parse multi-type and topics
    const selectedTypes = Array.isArray(types)
      ? types
      : (types ? String(types).split(',').map(s => s.trim()).filter(Boolean) : []);
    const effectiveTypes = selectedTypes.length ? selectedTypes : [type || 'fill_blank'];
    const selectedTopics = Array.isArray(topics)
      ? topics
      : (topics ? String(topics).split(',').map(s => s.trim()).filter(Boolean) : []);

    // Generate exercises using AI if key available
    let exercises;
    if (openai) {
      try {
        // Use first type as primary for normalization, but instruct AI for multi-type as applicable
        const primaryType = effectiveTypes[0] || 'fill_blank';
        const prompt = getExerciseGenerationPrompt(
          primaryType,
          parseInt(count),
          level,
          scenario,
          mistakes,
          vocabulary,
          effectiveTypes,
          selectedTopics,
          knownMode || null
        );
        
        const completion = await openai.chat.completions.create({
          model: OPENAI_MODEL,
          messages: [
            { role: 'system', content: 'You are an expert French language teacher creating exercises.' },
            { role: 'user', content: prompt }
          ],
          temperature: 0.7,
          response_format: { type: 'json_object' }
        });

        const result = JSON.parse(completion.choices[0].message.content);
        const raw = Array.isArray(result.exercises) ? result.exercises : (Array.isArray(result) ? result : []);
        // Normalize and ensure required fields
        exercises = (raw || []).map((ex, idx) => ({
          id: ex.id ?? idx + 1,
          type: ex.type || primaryType,
          question: ex.question,
          options: ex.options || [],
          correctAnswer: ex.correctAnswer,
          explanation: ex.explanation || '',
          topicKey: ex.topicKey || (selectedTopics[0] || 'general'),
          difficulty: typeof ex.difficulty === 'number' ? ex.difficulty : 2,
        })).slice(0, parseInt(count));

        // If multi-type requested and AI returned single-type, augment via mock to reach target count
        if (effectiveTypes.length > 1 && exercises.length < parseInt(count)) {
          const needed = parseInt(count) - exercises.length;
          const mock = generateMockExercises(effectiveTypes, needed, mistakes, vocabulary, level, scenario, selectedTopics, knownMode);
          // Ensure unique IDs
          let maxId = exercises.reduce((m, e) => Math.max(m, Number(e.id) || 0), 0);
          const withIds = mock.map((m) => ({ ...m, id: ++maxId }));
          exercises = exercises.concat(withIds).slice(0, parseInt(count));
        }
      } catch (aiError) {
        console.error('OpenAI generation failed, falling back to mock:', aiError);
        exercises = generateMockExercises(effectiveTypes, parseInt(count), mistakes, vocabulary, level, scenario, selectedTopics, knownMode);
      }
    } else {
      exercises = generateMockExercises(effectiveTypes, parseInt(count), mistakes, vocabulary, level, scenario, selectedTopics, knownMode);
    }

    res.json({ exercises });
  } catch (error) {
    console.error('Generate exercises error:', error);
    res.status(500).json({ error: 'Failed to generate exercises' });
  }
});

/**
 * Create a new exercise session (optional - for tracking session start)
 */
router.post('/sessions', authenticateToken, async (req, res) => {
  try {
    const { types, level, topics, knownMode, count, scenario } = req.body;
    const userId = req.user.userId;
    const { prisma } = require('../db/prisma');

    const session = await prisma.exerciseSession.create({
      data: {
        userId,
        exerciseType: Array.isArray(types) && types.length > 1 ? 'mixed' : (types?.[0] || 'fill_blank'),
        types: types || undefined,
        topics: topics || undefined,
        level: level || 'A1',
        scenario: scenario || null,
        knownMode: knownMode || 'mixed',
        totalQuestions: count || 5,
        correctAnswers: 0,
        score: 0
      }
    });

    res.json({ sessionId: session.id });
  } catch (error) {
    console.error('Create session error:', error);
    res.status(500).json({ error: 'Failed to create session' });
  }
});

/**
 * Submit exercise answers and get feedback
 */
router.post('/submit', authenticateToken, async (req, res) => {
  try {
    const { exerciseType, answers, level, sessionId, types, topics, knownMode, scenario, exercises } = req.body;
    const userId = req.user.userId;
    const { prisma } = require('../db/prisma');

    // Calculate score
    let totalQuestions = 0;
    let correctAnswers = 0;
    if (Array.isArray(answers)) {
      totalQuestions = answers.length;
      correctAnswers = answers.filter(a => a && a.correct).length;
    } else if (answers && typeof answers === 'object') {
      totalQuestions = Object.keys(answers).length;
      correctAnswers = Object.values(answers).filter(a => a && a.correct).length;
    }
    const score = totalQuestions > 0 ? (correctAnswers / totalQuestions) * 100 : 0;

    // Prepare simple per-topic error stats for analysis prompt
    const topicStats = {};
    if (Array.isArray(exercises) && Array.isArray(answers)) {
      exercises.forEach((ex) => {
        const ans = answers.find(a => a && a.questionId === ex.id);
        const key = ex.topicKey || 'general';
        if (!topicStats[key]) topicStats[key] = { total: 0, wrong: 0 };
        topicStats[key].total += 1;
        if (ans && !ans.correct) topicStats[key].wrong += 1;
      });
    }

    // Optional AI analysis (Türkçe analiz)
    let analysis = null;
    if (openai) {
      try {
        const analysisPrompt = `Sen bir Fransızca eğitmenisin. Aşağıdaki quiz sonucunu analiz et ve SADECE JSON döndür. JSON anahtarları ve içerikleri TÜRKÇE olsun. Anahtarlar: gucluYonler (string[]), zayifYonler (string[]), oneriler (string[]), sonrakiKonular (string[]). Kısa ve aksiyon alınabilir olsun.\nSeviye: ${level || 'A1'}\nEgzersiz tipleri: ${(types||[exerciseType]).join(', ')}\nKonu istatistikleri: ${JSON.stringify(topicStats)}\nSkor: ${Math.round((answers?.filter?.(a=>a.correct).length || 0) / (answers?.length || 1) * 100)}%`;
        const completion = await openai.chat.completions.create({
          model: OPENAI_MODEL,
          messages: [
            { role: 'system', content: 'Sadece JSON üreten, kısa ve öz Türkçe öğrenme analizleri hazırlayan bir asistansın.' },
            { role: 'user', content: analysisPrompt }
          ],
          temperature: 0.4,
          response_format: { type: 'json_object' }
        });
        const raw = JSON.parse(completion.choices[0].message.content || '{}');
        // Normalleştir: Türkçe anahtarları tek bir nesnede topla ve frontend için aynı isimlerle ilet
        analysis = {
          strengths: raw.gucluYonler || [],
          weaknesses: raw.zayifYonler || [],
          recommendations: raw.oneriler || [],
          nextTopics: raw.sonrakiKonular || []
        };
      } catch (e) {
        // Heuristic fallback
        const weakTopics = Object.entries(topicStats)
          .filter(([, v]) => v.wrong >= Math.max(1, Math.ceil(v.total * 0.4)))
          .map(([k]) => k);
        analysis = {
          strengths: [(level || 'A1') + ' seviyesinde temel kelime ve yapı bilgisi'],
          weaknesses: weakTopics.map(t => `${t} konusunda hata oranı yüksek`),
          recommendations: ['Yanlış yaptığın konuları hedef alarak kısa setler çöz', 'Zaman uyumları ve bağlaçlarda pekiştirme yap'],
          nextTopics: weakTopics.length ? weakTopics : (topics || ['vocabulaire_base'])
        };
      }
    }

    // Store in database with full details
    const session = await prisma.exerciseSession.create({
      data: {
        userId,
        exerciseType: exerciseType || 'fill_blank',
        types: types || undefined,
        topics: topics || undefined,
        level: level || null,
        scenario: scenario || null,
        knownMode: knownMode || null,
        totalQuestions,
        correctAnswers,
        score,
        metadata: analysis ? { analysis } : undefined
      }
    }).catch(err => {
      console.log('ExerciseSession save failed:', err);
      return null;
    });

    // If exercises data provided, store questions and answers
    if (session && Array.isArray(exercises) && Array.isArray(answers)) {
      try {
        for (let i = 0; i < exercises.length; i++) {
          const ex = exercises[i];
          const ans = answers.find(a => a.questionId === ex.id);
          if (ex && ans) {
            const question = await prisma.exerciseQuestion.create({
              data: {
                sessionId: session.id,
                type: ex.type || 'fill_blank',
                prompt: ex.question || '',
                options: ex.options || undefined,
                correct: ex.correctAnswer || null,
                explanation: ex.explanation || null,
                topicKey: ex.topicKey || null,
                difficulty: ex.difficulty || null,
                order: i
              }
            });
            await prisma.exerciseAnswer.create({
              data: {
                questionId: question.id,
                userAnswer: ans.userAnswer || null,
                correct: ans.correct || false,
                timeMs: ans.timeMs || null
              }
            });
          }
        }
      } catch (detailErr) {
        console.warn('Failed to store question/answer details:', detailErr);
      }
    }

    // Award XP for completion - smart calculation
    // Base XP: 10 per question, bonus for correct answers, difficulty multiplier
    const baseXP = totalQuestions * 10;
    const correctBonus = correctAnswers * 15;
    const perfectBonus = (correctAnswers === totalQuestions && totalQuestions >= 5) ? 50 : 0;
    const xpEarned = baseXP + correctBonus + perfectBonus;
    
    await prisma.userProgress.upsert({
      where: { userId },
      update: { xp: { increment: xpEarned } },
      create: { userId, xp: xpEarned }
    }).catch(() => {});

    res.json({
      sessionId: session?.id,
      score: Math.round(score),
      correctAnswers,
      totalQuestions,
      xpEarned,
      feedback: score >= 80 ? 'Harika iş çıkardın!' : score >= 60 ? 'İyi gidiyorsun!' : 'Pratik yapmaya devam et!',
      analysis
    });
  } catch (error) {
    console.error('Submit exercises error:', error);
    res.status(500).json({ error: 'Failed to submit exercises' });
  }
});

/**
 * Get exercise history
 */
router.get('/history', authenticateToken, async (req, res) => {
  try {
    const { limit = 10, type, topic, level } = req.query;
    const userId = req.user.userId;
    const { prisma } = require('../db/prisma');

    const where = { userId };
    if (type) where.exerciseType = type;
    if (level) where.level = level;
    // topic filter would need JSON query - simplified for now

    const sessions = await prisma.exerciseSession.findMany({
      where,
      orderBy: { completedAt: 'desc' },
      take: parseInt(limit),
      include: {
        questions: {
          include: {
            answer: true
          },
          orderBy: { order: 'asc' }
        }
      }
    });

    res.json({ sessions });
  } catch (error) {
    console.error('Get history error:', error);
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

function generateMockExercises(types, count, mistakes, vocabulary, level = 'A1', scenario = null, topics = [], knownMode = null) {
  const templates = {
    fill_blank: [
      {
        question: "Je ___ au marché hier.",
        options: ['vais', 'suis allé', 'allais', 'irai'],
        correctAnswer: 'suis allé',
        explanation: "Passé composé kullanılır çünkü tamamlanmış bir eylem (dün).",
        type: 'fill_blank',
        topicKey: 'temps_passe_compose',
        difficulty: 2
      },
      {
        question: "Elle ___ une belle maison.",
        options: ['a', 'est', 'avoir', 'être'],
        correctAnswer: 'a',
        explanation: "Avoir fiili sahiplik için kullanılır.",
        type: 'fill_blank',
        topicKey: 'grammaire_avoir_etre',
        difficulty: 1
      },
      {
        question: "Nous ___ français depuis deux ans.",
        options: ['apprenons', 'apprenions', 'avons appris', 'apprendrons'],
        correctAnswer: 'apprenons',
        explanation: "Présent kullanılır çünkü hala devam eden bir eylem.",
        type: 'fill_blank',
        topicKey: 'present_continu',
        difficulty: 1
      }
    ],
    multiple_choice: [
      {
        question: "Hangisi doğru cümle?",
        options: [
          'Je suis allé à la parc',
          'Je suis allé au parc',
          'Je suis allé à le parc',
          'Je suis allé du parc'
        ],
        correctAnswer: 'Je suis allé au parc',
        explanation: "'Parc' eril isim, 'à + le' = 'au' olur.",
        type: 'multiple_choice',
        topicKey: 'article_contraction_au',
        difficulty: 1
      },
      {
        question: "'Teşekkür ederim' Fransızca'da nasıl söylenir?",
        options: ['Merci', 'Pardon', 'Bonjour', 'Au revoir'],
        correctAnswer: 'Merci',
        explanation: "'Merci' teşekkür etmek için kullanılır.",
        type: 'multiple_choice',
        topicKey: 'vocabulaire_politesse',
        difficulty: 1
      }
    ],
    translation: [
      {
        question: "Türkçe'ye çevir: 'Je parle français'",
        options: [
          'Fransızca konuşuyorum',
          'Fransızca öğreniyorum',
          'Fransızca biliyorum',
          'Fransızca seviyorum'
        ],
        correctAnswer: 'Fransızca konuşuyorum',
        explanation: "'Parler' konuşmak demektir.",
        type: 'translation',
        topicKey: 'vocabulaire_base',
        difficulty: 1
      }
    ],
    matching: [
      {
        question: "Eşleştirme: Kelime - Anlam",
        options: [
          'pain — ekmek',
          'fromage — peynir',
          'pomme — elma',
          'eau — su'
        ],
        correctAnswer: 'conceptual',
        explanation: "Her satır doğru eşleştirme örneğidir.",
        type: 'matching',
        topicKey: 'vocab_marche',
        difficulty: 1
      }
    ],
    conjugation: [
      {
        question: "Conjuguez le verbe 'aller' au présent: Nous ___ au marché.",
        options: ['va', 'vas', 'allons', 'allez'],
        correctAnswer: 'allons',
        explanation: "Nous → allons.",
        type: 'conjugation',
        topicKey: 'conjugaison_present_aller',
        difficulty: 2
      }
    ]
  };

  const poolTypes = Array.isArray(types) ? types : [types].filter(Boolean);
  const resolvedTypes = poolTypes.length ? poolTypes : ['fill_blank'];

  // Build combined list
  const combined = [];
  // Round-robin from each requested type to reach count
  let idx = 0;
  while (combined.length < count) {
    const t = resolvedTypes[idx % resolvedTypes.length];
    const set = templates[t] || templates.fill_blank;
    // pick item by rotation
    const item = set[(Math.floor(idx / resolvedTypes.length)) % set.length];
    const topicKey = topics[combined.length % (topics.length || 1)] || item.topicKey || 'general';
    // Adjust difficulty per knownMode heuristically
    let adjustedDifficulty = item.difficulty ?? 2;
    if (knownMode === 'unknown') {
      adjustedDifficulty = Math.min(5, (adjustedDifficulty || 2) + 1);
    } else if (knownMode === 'known') {
      adjustedDifficulty = Math.max(1, (adjustedDifficulty || 2) - 1);
    }
    combined.push({
      id: combined.length + 1,
      type: t,
      question: item.question,
      options: item.options,
      correctAnswer: item.correctAnswer,
      explanation: item.explanation,
      topicKey,
      difficulty: adjustedDifficulty,
    });
    idx++;
  }

  return combined.slice(0, count);
}

module.exports = router;
