const express = require('express');
const { authRequired } = require('../middleware/auth');
const { prisma } = require('../db/prisma');
const OpenAI = require('openai');

const router = express.Router();
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Minimal scenarios dataset served by backend to remove frontend mocks
// Note: No emojis in titles per design guidelines
const items = [
  {
    id: 'restaurant',
    title: 'Au Restaurant',
    description: 'Restoranda sipariş verme ve hesap ödeme',
    level: 'A2-B1',
    vocabulary: ['menu', 'commander', 'addition', 'serveur'],
    situations: ['Masa rezervasyonu yapma', 'Yemek sipariş etme', 'Özel isteklerde bulunma', 'Hesap isteme ve ödeme'],
  },
  {
    id: 'hotel',
    title: "À l'Hôtel",
    description: 'Otel rezervasyonu ve check-in işlemleri',
    level: 'A2-B1',
    vocabulary: ['réservation', 'chambre', 'clé', 'réception'],
    situations: ['Oda rezervasyonu', 'Check-in yapma', 'Oda servisi isteme', 'Şikayet bildirme'],
  },
  {
    id: 'shopping',
    title: 'Faire les Courses',
    description: 'Alışveriş yapma ve fiyat sorma',
    level: 'A1-A2',
    vocabulary: ['prix', 'acheter', 'payer', 'taille'],
    situations: ['Ürün sorma', 'Fiyat öğrenme', 'Beden/boyut sorma', 'Ödeme yapma'],
  },
  {
    id: 'directions',
    title: 'Demander son Chemin',
    description: 'Yol tarifi sorma ve verme',
    level: 'A2',
    vocabulary: ['gauche', 'droite', 'tout droit', 'tourner'],
    situations: ['Yol sorma', 'Yön tarifi anlama', 'Mesafe öğrenme', 'Ulaşım seçenekleri'],
  },
];

// Get all scenarios (official + user's custom scenarios)
router.get('/', authRequired, async (req, res) => {
  try {
    const userId = req.user.userId;
    
    // Get user's custom scenarios from DB
    const customScenarios = await prisma.scenario.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' }
    });
    
    // Combine official scenarios with custom ones
    const allScenarios = [
      ...items.map(s => ({ ...s, isOfficial: true })),
      ...customScenarios.map(s => ({
        id: s.id,
        title: s.title,
        description: s.description,
        level: s.level,
        category: s.category,
        icon: s.icon,
        vocabulary: s.vocabulary,
        situations: s.situations,
        sampleDialogue: s.sampleDialogue,
        goals: s.goals,
        estimatedTime: s.estimatedTime,
        difficulty: s.difficulty,
        isOfficial: s.isOfficial,
        isFavorite: s.isFavorite,
        usageCount: s.usageCount,
        createdAt: s.createdAt
      }))
    ];
    
    res.json({ items: allScenarios });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch scenarios' });
  }
});

// Create custom scenario with AI assistance
router.post('/generate', authRequired, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { topic, level, category, goals, customVocabulary } = req.body;
    
    if (!topic || !level) {
      return res.status(400).json({ error: 'Topic and level are required' });
    }
    
    // Use AI to generate scenario details
    const prompt = `Create a French conversation scenario for language learning.

Topic: ${topic}
Level: ${level}
Category: ${category || 'General'}
Goals: ${goals || 'Practice conversation'}

Generate:
1. A clear title in French
2. A brief description in Turkish (2-3 sentences)
3. 8-10 key vocabulary words in French
4. 5-6 realistic situations for this scenario
5. A short sample dialogue (4-6 exchanges) in French
6. Estimated time in minutes (5-15)
7. Difficulty rating (1-5)

Return as JSON with keys: title, description, vocabulary (array), situations (array), sampleDialogue (string), estimatedTime (number), difficulty (number)`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.8
    });
    
    const generated = JSON.parse(completion.choices[0].message.content);
    
    // Merge custom vocabulary if provided
    const finalVocabulary = customVocabulary 
      ? [...new Set([...generated.vocabulary, ...customVocabulary])]
      : generated.vocabulary;
    
    // Create scenario in database
    const scenario = await prisma.scenario.create({
      data: {
        userId,
        title: generated.title,
        description: generated.description,
        level,
        category: category || 'Özel',
        icon: getIconForCategory(category),
        vocabulary: finalVocabulary,
        situations: generated.situations,
        sampleDialogue: generated.sampleDialogue,
        goals: goals ? [goals] : [],
        estimatedTime: generated.estimatedTime || 10,
        difficulty: generated.difficulty || 3,
        isOfficial: false,
        isFavorite: false
      }
    });
    
    res.json({ scenario });
  } catch (e) {
    console.error('Scenario generation error:', e);
    res.status(500).json({ error: 'Failed to generate scenario' });
  }
});

// Update scenario (toggle favorite, increment usage)
router.patch('/:id', authRequired, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { id } = req.params;
    const { isFavorite, incrementUsage } = req.body;
    
    const scenario = await prisma.scenario.findFirst({
      where: { id, userId }
    });
    
    if (!scenario) {
      return res.status(404).json({ error: 'Scenario not found' });
    }
    
    const updateData = {};
    if (typeof isFavorite === 'boolean') updateData.isFavorite = isFavorite;
    if (incrementUsage) {
      updateData.usageCount = { increment: 1 };
      updateData.lastUsedAt = new Date();
    }
    
    const updated = await prisma.scenario.update({
      where: { id },
      data: updateData
    });
    
    res.json({ scenario: updated });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update scenario' });
  }
});

// Delete custom scenario
router.delete('/:id', authRequired, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { id } = req.params;
    
    const scenario = await prisma.scenario.findFirst({
      where: { id, userId }
    });
    
    if (!scenario) {
      return res.status(404).json({ error: 'Scenario not found' });
    }
    
    await prisma.scenario.delete({ where: { id } });
    
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to delete scenario' });
  }
});

// Helper function to assign icons based on category
function getIconForCategory(category) {
  const icons = {
    'Seyahat': '✈️',
    'Yemek': '🍽️',
    'Alışveriş': '🛍️',
    'İş': '💼',
    'Eğitim': '📚',
    'Sağlık': '🏥',
    'Sosyal': '👥',
    'Acil': '🚨',
    'Eğlence': '🎭',
    'Spor': '⚽',
    'Teknoloji': '💻',
    'Özel': '⭐'
  };
  return icons[category] || '💬';
}

module.exports = router;
