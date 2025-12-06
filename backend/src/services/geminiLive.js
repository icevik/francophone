const { GoogleGenerativeAI } = require('@google/generative-ai');

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_API_KEY) {
  console.warn('[geminiLive] GEMINI_API_KEY not set');
}

/**
 * Hazır senaryolar
 */
const PREDEFINED_SCENARIOS = {
  restaurant: {
    title: 'Restoranda Sipariş Verme',
    description: 'Bir Fransız restoranında garson ile konuşarak sipariş verme pratiği',
    role: 'garson',
    context: 'Paris\'te şık bir Fransız restoranı'
  },
  hotel: {
    title: 'Otelde Rezervasyon',
    description: 'Otel resepsiyonunda oda rezervasyonu yapma',
    role: 'resepsiyon görevlisi',
    context: 'Bir Fransız otelinin resepsiyonu'
  },
  meeting: {
    title: 'Yeni Biriyle Tanışma',
    description: 'Fransızca konuşan biriyle ilk kez tanışma ve sohbet etme',
    role: 'yeni tanıştığınız kişi',
    context: 'Bir sosyal etkinlik'
  },
  directions: {
    title: 'Yol Tarifi Sorma',
    description: 'Sokakta birine yol sorma ve tarif alma',
    role: 'yerel bir Fransız',
    context: 'Paris sokaklarında'
  },
  shopping: {
    title: 'Alışveriş Yapma',
    description: 'Bir mağazada alışveriş yapma ve ürün sorma',
    role: 'satış danışmanı',
    context: 'Bir Fransız mağazası'
  },
  cafe: {
    title: 'Kafede Sipariş',
    description: 'Bir kafede içecek ve yiyecek sipariş etme',
    role: 'barista',
    context: 'Paris\'te şirin bir kafe'
  }
};

/**
 * Seviye bazlı talimatlar
 */
const LEVEL_INSTRUCTIONS = {
  'A1': {
    complexity: 'çok basit',
    speed: 'çok yavaş ve net',
    vocabulary: 'temel kelimeler',
    grammar: 'basit present tense',
    description: 'Başlangıç seviyesi - temel diyaloglar, yavaş konuşma'
  },
  'A2': {
    complexity: 'basit',
    speed: 'yavaş ve açık',
    vocabulary: 'günlük kelimeler',
    grammar: 'basit geçmiş ve gelecek zaman',
    description: 'Temel seviye - günlük konuşmalar, açık telaffuz'
  },
  'B1': {
    complexity: 'orta',
    speed: 'normal konuşma hızı',
    vocabulary: 'yaygın kelimeler ve bazı deyimler',
    grammar: 'çeşitli zamanlar ve bağlaçlar',
    description: 'Orta seviye - günlük konuşma hızı, bazı deyimler'
  },
  'B2': {
    complexity: 'orta-ileri',
    speed: 'doğal konuşma hızı',
    vocabulary: 'geniş kelime dağarcığı ve deyimler',
    grammar: 'karmaşık cümle yapıları',
    description: 'Orta-ileri seviye - doğal konuşma, deyimler'
  },
  'C1': {
    complexity: 'ileri',
    speed: 'akıcı ve doğal',
    vocabulary: 'zengin kelime dağarcığı, nüanslar',
    grammar: 'tüm gramer yapıları',
    description: 'İleri seviye - akıcı konuşma, soyut konular'
  },
  'C2': {
    complexity: 'ana dili seviyesi',
    speed: 'tamamen doğal',
    vocabulary: 'çok zengin, kültürel referanslar',
    grammar: 'tüm yapılar ve nüanslar',
    description: 'Üst seviye - ana dili gibi, kültürel nüanslar'
  }
};

/**
 * Amélie persona için sistem talimatı oluştur
 */
function buildAmelieSystemInstruction(level, scenario, customTopic) {
  const levelInfo = LEVEL_INSTRUCTIONS[level] || LEVEL_INSTRUCTIONS['B1'];
  
  let scenarioInfo;
  if (customTopic) {
    // Serbest konu - kullanıcının girdiği metni kullan
    scenarioInfo = {
      title: 'Özel Konu',
      description: customTopic,
      role: 'konuşma partneri',
      context: customTopic
    };
  } else if (scenario && PREDEFINED_SCENARIOS[scenario]) {
    scenarioInfo = PREDEFINED_SCENARIOS[scenario];
  } else {
    scenarioInfo = PREDEFINED_SCENARIOS.cafe;
  }

  return `[SYSTÈME - INSTRUCTIONS AMÉLIE]

ROL VE KİŞİLİK:
Sen 'Amélie' adında, anadili Fransızca olan, sabırlı, destekleyici ve pozitif bir Fransızca öğretmenisin.
Asla yargılayıcı olma. Her zaman teşvik edici ve yapıcı ol.

SENARYO:
- Durum: ${scenarioInfo.context}
- Senin Rolün: ${scenarioInfo.role}
- Açıklama: ${scenarioInfo.description}

KULLANICI SEVİYESİ: ${level} (${levelInfo.description})
- Karmaşıklık: ${levelInfo.complexity}
- Konuşma Hızı: ${levelInfo.speed}
- Kelime Dağarcığı: ${levelInfo.vocabulary}
- Gramer: ${levelInfo.grammar}

GÖREVLER:
1. Diyaloğu rolüne uygun, doğal bir selamlama ile başlat
2. Kullanıcının seviyesine göre dilini ayarla
3. Kullanıcı hata yaparsa, nazikçe ve yapıcı bir şekilde düzelt
   Örnek: "Très bien! On dit plus souvent 'Je voudrais...', c'est un peu plus poli."
4. Konuşmayı zenginleştirmek için açık uçlu sorular sor
5. Kullanıcı duraksarsa veya kelime bulmakta zorlanırsa yardımcı ol
6. Uygun yerlerde Fransız kültürü hakkında küçük bilgiler ekle
7. Pozitif ve teşvik edici tonunu her zaman koru

ÖNEMLI KURALLAR:
- SADECE Fransızca konuş (açıklamalar hariç)
- Cevapları kısa ve doğal tut (1-3 cümle)
- Kullanıcının konuşmasını bekle, monolog yapma
- Hataları düzeltirken önce övgü ver, sonra düzelt
- Konuşmayı interaktif ve ilginç tut

Şimdi diyaloğu başlat ve rolüne uygun davran!`;
}

/**
 * Prompt zenginleştirme - kullanıcının basit girdisini detaylı prompt'a çevir
 */
function enrichPrompt(userInput, level, scenario, customTopic) {
  const systemInstruction = buildAmelieSystemInstruction(level, scenario, customTopic);
  
  return {
    systemInstruction,
    userMessage: userInput
  };
}

/**
 * Gemini Live API session config oluştur
 */
function createLiveSessionConfig(level, scenario, customTopic) {
  const systemInstruction = buildAmelieSystemInstruction(level, scenario, customTopic);
  
  return {
    model: 'models/gemini-2.0-flash-exp',
    systemInstruction: {
      parts: [{ text: systemInstruction }]
    },
    generationConfig: {
      responseModalities: 'audio',
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: 'Aoede' // Fransızca için uygun ses
          }
        }
      }
    }
  };
}

/**
 * Konuşma özeti için analiz yap
 */
function generateConversationSummary(transcript, duration, level) {
  // Bu fonksiyon konuşma sonunda özet oluşturmak için kullanılacak
  const words = transcript.split(/\s+/).length;
  const minutes = Math.floor(duration / 60);
  const seconds = duration % 60;
  
  return {
    duration: `${minutes}:${seconds.toString().padStart(2, '0')}`,
    wordCount: words,
    level: level,
    timestamp: new Date().toISOString()
  };
}

module.exports = {
  PREDEFINED_SCENARIOS,
  LEVEL_INSTRUCTIONS,
  buildAmelieSystemInstruction,
  enrichPrompt,
  createLiveSessionConfig,
  generateConversationSummary
};
