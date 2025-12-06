
/**
 * -----------------------------------------------------------------------
 * * Bu sayfaya dokunmayın. Çalışıyorsa (ki mucizevi bir şekilde çalışıyor)
 * sakın "şurasını düzelteyim" demeyin.
 * Bu kodun tutkalı benim gözyaşlarım.
 * -----------------------------------------------------------------------
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');
const OpenAI = require('openai');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/**
 * Fransızca gramer kategorileri
 */
const GRAMMAR_CATEGORIES = {
  tenses: {
    name: 'Zamanlar',
    topics: ['présent', 'passé_composé', 'imparfait', 'futur', 'conditionnel', 'subjonctif']
  },
  articles: {
    name: 'Artikeller',
    topics: ['défini', 'indéfini', 'partitif', 'contracté']
  },
  pronouns: {
    name: 'Zamirler',
    topics: ['personnel', 'possessif', 'démonstratif', 'relatif', 'COD', 'COI', 'y', 'en']
  },
  adjectives: {
    name: 'Sıfatlar',
    topics: ['accord', 'position', 'comparatif', 'superlatif']
  },
  verbs: {
    name: 'Fiiller',
    topics: ['conjugaison', 'auxiliaires', 'modaux', 'pronominaux', 'irréguliers']
  },
  syntax: {
    name: 'Sözdizimi',
    topics: ['ordre_des_mots', 'négation', 'interrogation', 'accord_sujet_verbe']
  },
  prepositions: {
    name: 'Edatlar',
    topics: ['à', 'de', 'en', 'dans', 'pour', 'avec', 'sans']
  }
};

/**
 * Yaygın gramer hataları
 */
const COMMON_GRAMMAR_ERRORS = {
  article_missing: {
    pattern: /^[A-Z][a-z]+\s+(est|sont|a|ont)/,
    correction: 'Fransızcada isimler genellikle artikelle kullanılır',
    example: 'Chat est noir → Le chat est noir'
  },
  verb_conjugation: {
    pattern: /\b(je|tu|il|elle|nous|vous|ils|elles)\s+\w+er\b/,
    correction: 'Fiil çekimi hatalı olabilir',
    example: 'Je manger → Je mange'
  },
  gender_agreement: {
    pattern: /\b(un|le)\s+\w+e\b/,
    correction: 'Cinsiyet uyumu kontrol edilmeli',
    example: 'un table → une table'
  },
  plural_agreement: {
    pattern: /\b(les|des)\s+\w+[^sx]\b/,
    correction: 'Çoğul eki eksik olabilir',
    example: 'les chat → les chats'
  }
};

/**
 * Kapsamlı gramer analizi yap
 */
async function analyzeGrammar(text, level, context = null) {
  try {
    // 1. Gemini ile detaylı gramer analizi
    const geminiAnalysis = await analyzeWithGemini(text, level, context);
    
    // 2. OpenAI ile çapraz kontrol
    const openaiAnalysis = await analyzeWithOpenAI(text, level);
    
    // 3. Sonuçları birleştir ve zenginleştir
    const combinedAnalysis = combineAnalyses(geminiAnalysis, openaiAnalysis);
    
    // 4. Seviye bazlı öneriler ekle
    const suggestions = generateGrammarSuggestions(combinedAnalysis, level);
    
    // 5. Gramer skoru hesapla
    const grammarScore = calculateGrammarScore(combinedAnalysis, level);
    
    return {
      text,
      level,
      score: grammarScore,
      errors: combinedAnalysis.errors,
      corrections: combinedAnalysis.corrections,
      suggestions,
      categories: combinedAnalysis.categories,
      complexity: combinedAnalysis.complexity,
      timestamp: new Date().toISOString()
    };
    
  } catch (error) {
    console.error('[GrammarAnalysis] Error:', error);
    throw error;
  }
}

/**
 * Gemini ile gramer analizi
 */
async function analyzeWithGemini(text, level, context) {
  try {
    const model = genAI.getGenerativeModel({ 
      model: 'gemini-2.0-flash-exp'
    });
    
    const prompt = `Tu es un expert en grammaire française. Analyse ce texte en détail:

TEXTE: "${text}"
NIVEAU: ${level}
${context ? `CONTEXTE: ${context}` : ''}

Fais une analyse grammaticale complète:

1. ERREURS GRAMMATICALES:
   - Identifie toutes les erreurs (temps, accords, articles, prépositions, etc.)
   - Classe par catégorie
   - Donne la correction et l'explication

2. STRUCTURES UTILISÉES:
   - Temps verbaux utilisés
   - Structures syntaxiques
   - Complexité des phrases

3. POINTS FORTS:
   - Ce qui est bien fait
   - Structures correctes

4. RECOMMANDATIONS:
   - Points à améliorer
   - Exercices suggérés

Réponds en JSON avec cette structure exacte:
{
  "errors": [
    {
      "category": "verbs|articles|pronouns|adjectives|syntax|prepositions",
      "type": "type_spécifique",
      "text": "texte_erroné",
      "correction": "correction",
      "explanation": "explication_détaillée",
      "severity": "high|medium|low",
      "position": {"start": 0, "end": 10}
    }
  ],
  "structures": {
    "tenses": ["présent", "passé_composé"],
    "complexity": "simple|intermediate|complex",
    "sentenceTypes": ["déclarative", "interrogative"]
  },
  "strengths": ["point_fort_1", "point_fort_2"],
  "recommendations": [
    {
      "topic": "sujet",
      "priority": "high|medium|low",
      "advice": "conseil",
      "exercises": ["exercice_1"]
    }
  ]
}`;

    const result = await model.generateContent(prompt);
    const response = result.response.text();
    
    // JSON parse
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    
    return getDefaultAnalysis();
    
  } catch (error) {
    console.error('[GrammarAnalysis] Gemini error:', error);
    return getDefaultAnalysis();
  }
}

/**
 * OpenAI ile gramer analizi
 */
async function analyzeWithOpenAI(text, level) {
  try {
    const completion = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `Tu es un professeur de français expert en grammaire. Analyse le texte suivant et identifie les erreurs grammaticales. Niveau: ${level}`
        },
        {
          role: 'user',
          content: `Analyse ce texte: "${text}"\n\nRéponds en JSON avec: {"errors": [{"type": "...", "text": "...", "correction": "...", "explanation": "..."}], "score": 0-100}`
        }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3
    });
    
    return JSON.parse(completion.choices[0].message.content);
    
  } catch (error) {
    console.error('[GrammarAnalysis] OpenAI error:', error);
    return { errors: [], score: 50 };
  }
}

/**
 * Analizleri birleştir
 */
function combineAnalyses(geminiAnalysis, openaiAnalysis) {
  // Hataları birleştir ve deduplicate et
  const allErrors = [...(geminiAnalysis.errors || []), ...(openaiAnalysis.errors || [])];
  
  const uniqueErrors = allErrors.reduce((acc, error) => {
    const key = `${error.type}_${error.text}`;
    if (!acc.has(key)) {
      acc.set(key, error);
    }
    return acc;
  }, new Map());
  
  const errors = Array.from(uniqueErrors.values());
  
  // Kategorilere göre grupla
  const categories = {};
  errors.forEach(error => {
    const cat = error.category || 'other';
    if (!categories[cat]) {
      categories[cat] = [];
    }
    categories[cat].push(error);
  });
  
  // Düzeltmeleri oluştur
  const corrections = errors.map(error => ({
    original: error.text,
    corrected: error.correction,
    explanation: error.explanation,
    category: error.category
  }));
  
  return {
    errors,
    corrections,
    categories,
    structures: geminiAnalysis.structures || {},
    strengths: geminiAnalysis.strengths || [],
    complexity: geminiAnalysis.structures?.complexity || 'intermediate'
  };
}

/**
 * Gramer skoru hesapla
 */
function calculateGrammarScore(analysis, level) {
  const errorCount = analysis.errors.length;
  const textLength = analysis.errors.reduce((sum, e) => sum + (e.text?.length || 0), 0);
  
  // Seviye bazlı tolerans
  const levelTolerance = {
    'A1': 0.3, 'A2': 0.25, 'B1': 0.2, 'B2': 0.15, 'C1': 0.1, 'C2': 0.05
  };
  const tolerance = levelTolerance[level] || 0.2;
  
  // Hata şiddeti ağırlıkları
  const severityWeights = { high: 3, medium: 2, low: 1 };
  const weightedErrors = analysis.errors.reduce((sum, e) => 
    sum + (severityWeights[e.severity] || 2), 0
  );
  
  // Temel skor (100'den başla)
  let score = 100;
  
  // Hata cezası
  const errorPenalty = Math.min(weightedErrors * 5, 50);
  score -= errorPenalty;
  
  // Karmaşıklık bonusu
  const complexityBonus = {
    'simple': 0,
    'intermediate': 5,
    'complex': 10
  };
  score += complexityBonus[analysis.complexity] || 0;
  
  // Seviye uyumu
  if (level === 'C1' || level === 'C2') {
    score += 5; // İleri seviye için bonus
  }
  
  return {
    total: Math.max(0, Math.min(100, Math.round(score))),
    breakdown: {
      baseScore: 100,
      errorPenalty: Math.round(errorPenalty),
      complexityBonus: complexityBonus[analysis.complexity] || 0,
      errorCount,
      weightedErrors
    }
  };
}

/**
 * Gramer önerileri oluştur
 */
function generateGrammarSuggestions(analysis, level) {
  const suggestions = [];
  
  // Kategori bazlı öneriler
  Object.entries(analysis.categories).forEach(([category, errors]) => {
    if (errors.length > 0) {
      const categoryInfo = GRAMMAR_CATEGORIES[category];
      suggestions.push({
        category,
        categoryName: categoryInfo?.name || category,
        errorCount: errors.length,
        priority: errors.length > 2 ? 'high' : 'medium',
        recommendation: `${categoryInfo?.name || category} konusunda ${errors.length} hata tespit edildi. Bu konuyu tekrar gözden geçirin.`,
        topics: categoryInfo?.topics || [],
        exercises: generateExerciseSuggestions(category, level)
      });
    }
  });
  
  // Genel öneriler
  if (analysis.errors.length > 5) {
    suggestions.push({
      category: 'general',
      priority: 'high',
      recommendation: 'Temel gramer kurallarını tekrar gözden geçirmeniz önerilir.',
      exercises: ['Günlük yazma pratiği', 'Gramer alıştırmaları']
    });
  }
  
  // Seviye bazlı öneriler
  if (level === 'A1' || level === 'A2') {
    suggestions.push({
      category: 'level',
      priority: 'medium',
      recommendation: 'Temel fiil çekimlerini ve artikelleri öğrenmeye odaklanın.',
      resources: ['Conjugaison.com', 'Français Facile']
    });
  }
  
  return suggestions;
}

/**
 * Egzersiz önerileri oluştur
 */
function generateExerciseSuggestions(category, level) {
  const exercises = {
    verbs: [
      'Fiil çekim tabloları çalışın',
      'Her gün 10 fiil çekimi yazın',
      'Düzensiz fiilleri ezberleyin'
    ],
    articles: [
      'İsimlerin cinsiyetlerini öğrenin',
      'Artikel kullanım kurallarını tekrar edin',
      'Her yeni kelimeyi artikeliyle birlikte öğrenin'
    ],
    pronouns: [
      'Zamir kullanım örnekleri inceleyin',
      'COD/COI ayrımını pratikte uygulayın',
      'Y ve EN zamirlerini örneklerle çalışın'
    ],
    syntax: [
      'Cümle yapısı örnekleri inceleyin',
      'Kelime sırası alıştırmaları yapın',
      'Olumsuz cümle kurun'
    ]
  };
  
  return exercises[category] || ['Genel gramer alıştırmaları yapın'];
}

/**
 * Varsayılan analiz
 */
function getDefaultAnalysis() {
  return {
    errors: [],
    structures: {
      tenses: [],
      complexity: 'intermediate',
      sentenceTypes: []
    },
    strengths: [],
    recommendations: []
  };
}

/**
 * Gramer ilerleme analizi
 */
async function analyzeGrammarProgress(userId, prisma) {
  try {
    const records = await prisma.grammarRecord.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    
    if (records.length === 0) {
      return {
        averageScore: 0,
        improvement: 0,
        weakCategories: [],
        strongCategories: [],
        totalAnalyses: 0
      };
    }
    
    // Ortalama skor
    const averageScore = records.reduce((sum, r) => sum + r.score, 0) / records.length;
    
    // İlerleme
    const recent = records.slice(0, 10);
    const older = records.slice(10, 20);
    const recentAvg = recent.reduce((sum, r) => sum + r.score, 0) / recent.length;
    const olderAvg = older.length > 0 
      ? older.reduce((sum, r) => sum + r.score, 0) / older.length 
      : recentAvg;
    const improvement = recentAvg - olderAvg;
    
    // Kategori analizi
    const categoryScores = {};
    records.forEach(record => {
      Object.entries(record.categories || {}).forEach(([cat, errors]) => {
        if (!categoryScores[cat]) {
          categoryScores[cat] = { total: 0, count: 0 };
        }
        categoryScores[cat].total += errors.length;
        categoryScores[cat].count += 1;
      });
    });
    
    const categoryAverages = Object.entries(categoryScores).map(([cat, data]) => ({
      category: cat,
      averageErrors: data.total / data.count
    }));
    
    const weakCategories = categoryAverages
      .sort((a, b) => b.averageErrors - a.averageErrors)
      .slice(0, 3);
    
    const strongCategories = categoryAverages
      .sort((a, b) => a.averageErrors - b.averageErrors)
      .slice(0, 3);
    
    return {
      averageScore: Math.round(averageScore),
      improvement: Math.round(improvement * 10) / 10,
      weakCategories,
      strongCategories,
      totalAnalyses: records.length
    };
    
  } catch (error) {
    console.error('[GrammarAnalysis] Progress analysis error:', error);
    throw error;
  }
}

module.exports = {
  analyzeGrammar,
  analyzeGrammarProgress,
  GRAMMAR_CATEGORIES,
  COMMON_GRAMMAR_ERRORS
};
