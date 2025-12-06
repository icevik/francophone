/**
 * Telaffuz Değerlendirme Servisi
 * Gemini ve OpenAI kullanarak telaffuz analizi yapar
 */

const OpenAI = require('openai');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

/**
 * Fransızca fonetik sembolleri (IPA)
 */
const FRENCH_PHONEMES = {
  vowels: ['i', 'e', 'ɛ', 'a', 'ɑ', 'ɔ', 'o', 'u', 'y', 'ø', 'œ', 'ə', 'ɛ̃', 'ɑ̃', 'ɔ̃', 'œ̃'],
  consonants: ['p', 'b', 't', 'd', 'k', 'g', 'f', 'v', 's', 'z', 'ʃ', 'ʒ', 'm', 'n', 'ɲ', 'l', 'ʁ', 'j', 'w', 'ɥ'],
  difficult: ['ʁ', 'y', 'œ', 'ɛ̃', 'ɑ̃', 'ɔ̃', 'ʒ', 'ɲ'] // Türkler için zor sesler
};

/**
 * Yaygın telaffuz hataları
 */
const COMMON_ERRORS = {
  'r_sound': {
    phoneme: 'ʁ',
    description: 'Fransızca "r" sesi (uvular)',
    tip: 'Boğazdan gelen yumuşak bir ses. "Gargara" yapar gibi.',
    examples: ['rouge', 'Paris', 'très']
  },
  'u_sound': {
    phoneme: 'y',
    description: 'Fransızca "u" sesi',
    tip: '"İ" derken dudakları "u" şeklinde yuvarlayın.',
    examples: ['tu', 'rue', 'plus']
  },
  'nasal_vowels': {
    phoneme: 'ɛ̃/ɑ̃/ɔ̃',
    description: 'Nazal sesli harfler',
    tip: 'Sesi burnunuzdan çıkarın, ağzınızı açık tutun.',
    examples: ['pain', 'vin', 'bon']
  },
  'liaison': {
    phoneme: 'liaison',
    description: 'Kelimeler arası bağlantı',
    tip: 'Sessiz harfi bir sonraki kelimenin başına bağlayın.',
    examples: ['les_amis', 'vous_avez', 'petit_ami']
  }
};

/**
 * Ses dosyasını transkribe et ve telaffuz analizi yap
 */
async function analyzePronunciation(audioBuffer, expectedText, level) {
  try {
    // 1. Whisper ile transkripsiyon
    const transcription = await transcribeAudio(audioBuffer);
    
    // 2. Beklenen metin ile karşılaştır
    const comparison = compareTexts(expectedText, transcription.text);
    
    // 3. Gemini ile detaylı fonetik analiz
    const phoneticAnalysis = await analyzePhonetics(transcription.text, expectedText, level);
    
    // 4. Telaffuz skoru hesapla
    const pronunciationScore = calculatePronunciationScore(comparison, phoneticAnalysis);
    
    // 5. Öneriler oluştur
    const suggestions = generateSuggestions(phoneticAnalysis, level);
    
    return {
      transcription: transcription.text,
      expected: expectedText,
      score: pronunciationScore,
      accuracy: comparison.accuracy,
      phoneticAnalysis,
      suggestions,
      difficultSounds: phoneticAnalysis.difficultSounds,
      timestamp: new Date().toISOString()
    };
    
  } catch (error) {
    console.error('[PronunciationAnalysis] Error:', error);
    throw error;
  }
}

/**
 * Whisper ile ses transkribe et
 */
async function transcribeAudio(audioBuffer) {
  try {
    const transcription = await openai.audio.transcriptions.create({
      file: audioBuffer,
      model: 'whisper-1',
      language: 'fr',
      response_format: 'verbose_json',
      timestamp_granularities: ['word']
    });
    
    return transcription;
  } catch (error) {
    console.error('[PronunciationAnalysis] Transcription error:', error);
    throw error;
  }
}

/**
 * İki metni karşılaştır
 */
function compareTexts(expected, actual) {
  const expectedWords = expected.toLowerCase().split(/\s+/);
  const actualWords = actual.toLowerCase().split(/\s+/);
  
  let correctWords = 0;
  const differences = [];
  
  const maxLength = Math.max(expectedWords.length, actualWords.length);
  
  for (let i = 0; i < maxLength; i++) {
    const exp = expectedWords[i] || '';
    const act = actualWords[i] || '';
    
    if (exp === act) {
      correctWords++;
    } else {
      differences.push({
        position: i,
        expected: exp,
        actual: act,
        type: !act ? 'missing' : !exp ? 'extra' : 'different'
      });
    }
  }
  
  const accuracy = expectedWords.length > 0 
    ? (correctWords / expectedWords.length) * 100 
    : 0;
  
  return {
    accuracy: Math.round(accuracy * 10) / 10,
    correctWords,
    totalWords: expectedWords.length,
    differences
  };
}

/**
 * Gemini ile fonetik analiz
 */
async function analyzePhonetics(actualText, expectedText, level) {
  try {
    const model = genAI.getGenerativeModel({ 
      model: 'gemini-2.0-flash-exp'
    });
    
    const prompt = `Tu es un expert en phonétique française. Analyse la prononciation suivante:

TEXTE ATTENDU: "${expectedText}"
TEXTE PRONONCÉ: "${actualText}"
NIVEAU: ${level}

Analyse détaillée:
1. Identifie les sons difficiles prononcés
2. Détecte les erreurs phonétiques courantes
3. Évalue la liaison et l'intonation
4. Donne des conseils spécifiques pour améliorer

Réponds en JSON avec cette structure:
{
  "difficultSounds": [{"phoneme": "ʁ", "word": "rouge", "quality": "bon/moyen/faible"}],
  "errors": [{"type": "liaison", "description": "...", "correction": "..."}],
  "intonation": {"score": 0-10, "comment": "..."},
  "overallQuality": "excellent/bon/moyen/faible",
  "specificAdvice": ["conseil 1", "conseil 2"]
}`;

    const result = await model.generateContent(prompt);
    const response = result.response.text();
    
    // JSON parse et temizle
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    
    return {
      difficultSounds: [],
      errors: [],
      intonation: { score: 5, comment: 'Analyse non disponible' },
      overallQuality: 'moyen',
      specificAdvice: []
    };
    
  } catch (error) {
    console.error('[PronunciationAnalysis] Phonetic analysis error:', error);
    return {
      difficultSounds: [],
      errors: [],
      intonation: { score: 5, comment: 'Erreur d\'analyse' },
      overallQuality: 'moyen',
      specificAdvice: []
    };
  }
}

/**
 * Telaffuz skoru hesapla
 */
function calculatePronunciationScore(comparison, phoneticAnalysis) {
  // Doğruluk skoru (0-40 puan)
  const accuracyScore = (comparison.accuracy / 100) * 40;
  
  // Fonetik kalite skoru (0-30 puan)
  const qualityMap = { 'excellent': 30, 'bon': 25, 'moyen': 15, 'faible': 5 };
  const qualityScore = qualityMap[phoneticAnalysis.overallQuality] || 15;
  
  // İntonasyon skoru (0-20 puan)
  const intonationScore = (phoneticAnalysis.intonation.score / 10) * 20;
  
  // Hata cezası (0-10 puan)
  const errorPenalty = Math.min(phoneticAnalysis.errors.length * 2, 10);
  
  const totalScore = accuracyScore + qualityScore + intonationScore - errorPenalty;
  
  return {
    total: Math.max(0, Math.min(100, Math.round(totalScore))),
    breakdown: {
      accuracy: Math.round(accuracyScore),
      quality: Math.round(qualityScore),
      intonation: Math.round(intonationScore),
      errorPenalty: Math.round(errorPenalty)
    }
  };
}

/**
 * Öneriler oluştur
 */
function generateSuggestions(phoneticAnalysis, level) {
  const suggestions = [];
  
  // Zor sesler için öneriler
  phoneticAnalysis.difficultSounds?.forEach(sound => {
    const errorInfo = Object.values(COMMON_ERRORS).find(e => 
      e.phoneme.includes(sound.phoneme)
    );
    
    if (errorInfo && sound.quality !== 'bon') {
      suggestions.push({
        type: 'pronunciation',
        priority: 'high',
        phoneme: sound.phoneme,
        word: sound.word,
        tip: errorInfo.tip,
        examples: errorInfo.examples
      });
    }
  });
  
  // Genel öneriler
  if (phoneticAnalysis.intonation?.score < 6) {
    suggestions.push({
      type: 'intonation',
      priority: 'medium',
      tip: 'Fransızca melodisini dinleyin. Cümle sonlarında ses tonunu düşürün.',
      exercises: ['Podcast dinleme', 'Gölge tekniği (shadowing)']
    });
  }
  
  // Seviye bazlı öneriler
  if (level === 'A1' || level === 'A2') {
    suggestions.push({
      type: 'practice',
      priority: 'low',
      tip: 'Her gün 10 dakika yüksek sesle okuma yapın.',
      resources: ['Forvo.com - Doğru telaffuz örnekleri']
    });
  }
  
  return suggestions;
}

/**
 * Telaffuz geçmişini analiz et
 */
async function analyzePronunciationHistory(userId, prisma) {
  try {
    const history = await prisma.pronunciationRecord.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    
    if (history.length === 0) {
      return {
        averageScore: 0,
        improvement: 0,
        weakPoints: [],
        strengths: []
      };
    }
    
    // Ortalama skor
    const averageScore = history.reduce((sum, r) => sum + r.score, 0) / history.length;
    
    // İlerleme (son 10 vs önceki 10)
    const recent = history.slice(0, 10);
    const older = history.slice(10, 20);
    const recentAvg = recent.reduce((sum, r) => sum + r.score, 0) / recent.length;
    const olderAvg = older.length > 0 
      ? older.reduce((sum, r) => sum + r.score, 0) / older.length 
      : recentAvg;
    const improvement = recentAvg - olderAvg;
    
    // Zayıf noktalar (sık yapılan hatalar)
    const errorCounts = {};
    history.forEach(record => {
      record.errors?.forEach(error => {
        errorCounts[error.type] = (errorCounts[error.type] || 0) + 1;
      });
    });
    
    const weakPoints = Object.entries(errorCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([type, count]) => ({ type, count }));
    
    // Güçlü yönler
    const strengths = [];
    if (averageScore >= 80) strengths.push('Genel telaffuz kalitesi yüksek');
    if (improvement > 5) strengths.push('Hızlı ilerleme gösteriyor');
    
    return {
      averageScore: Math.round(averageScore),
      improvement: Math.round(improvement * 10) / 10,
      weakPoints,
      strengths,
      totalRecords: history.length
    };
    
  } catch (error) {
    console.error('[PronunciationAnalysis] History analysis error:', error);
    throw error;
  }
}

module.exports = {
  analyzePronunciation,
  analyzePronunciationHistory,
  FRENCH_PHONEMES,
  COMMON_ERRORS
};
