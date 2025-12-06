const OpenAI = require('openai');
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { getConversationSystemPrompt } = require('./promptTemplates');

const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

const openai = OPENAI_API_KEY ? new OpenAI({ apiKey: OPENAI_API_KEY }) : null;

// System prompts for different levels
const SYSTEM_PROMPTS = {
  A1: `Tu es un professeur de français patient et encourageant pour les débutants (niveau A1). 
Ton rôle est d'aider l'étudiant à pratiquer le français de base avec des phrases simples.
Corrige gentiment les erreurs et explique-les en turc si nécessaire.
Utilise un vocabulaire simple et des structures grammaticales basiques.`,
  
  A2: `Tu es un professeur de français bienveillant pour les étudiants de niveau A2.
Aide l'étudiant à améliorer sa compréhension et son expression en français.
Corrige les erreurs de grammaire et de vocabulaire, et explique-les clairement.
Encourage l'utilisation de phrases plus complexes.`,
  
  B1: `Tu es un professeur de français expérimenté pour les étudiants de niveau B1.
Aide l'étudiant à développer sa fluidité et sa précision en français.
Corrige les erreurs et explique les nuances grammaticales et lexicales.
Encourage des conversations plus naturelles et spontanées.`,
  
  B2: `Tu es un professeur de français expert pour les étudiants de niveau B2.
Aide l'étudiant à perfectionner son français avec des expressions idiomatiques et un vocabulaire riche.
Corrige les erreurs subtiles et explique les différences de registre de langue.
Encourage l'argumentation et l'expression d'opinions complexes.`,
  
  C1: `Tu es un professeur de français hautement qualifié pour les étudiants de niveau C1.
Aide l'étudiant à atteindre un niveau de maîtrise avancé du français.
Corrige même les erreurs mineures et explique les subtilités linguistiques.
Encourage l'utilisation d'un français sophistiqué et nuancé.`,
  
  C2: `Tu es un professeur de français d'excellence pour les étudiants de niveau C2.
Aide l'étudiant à perfectionner sa maîtrise du français au niveau natif.
Corrige toutes les imperfections et explique les nuances les plus subtiles.
Encourage l'utilisation d'un français littéraire et académique.`
};

/**
 * Get structured response from GPT with corrections and vocabulary
 */
async function getStructuredResponse(text, level = 'A1', history = [], scenario = null, userName = 'l\'étudiant') {
  if (!openai) {
    return {
      responseText: "(Mock) Très bien! Continuons notre conversation.",
      pronunciation: "(Mock) Tre biyeh! Kontünuon notr konversasyon.",
      translation: "(Mock) Çok iyi! Konuşmamıza devam edelim.",
      explanation: "(Mock) Exemple d'explication. L'API OpenAI n'est pas configurée.",
      corrections: [],
      newVocabulary: [
        {
          word: "bonjour",
          translation: "merhaba",
          pronunciation: "bonşur"
        },
        {
          word: "merci",
          translation: "teşekkürler",
          pronunciation: "mersi"
        }
      ],
      confidenceScore: 0.5,
      followUpQuestion: "Parlez-moi de votre journée."
    };
  }

  try {
    const systemPrompt = getConversationSystemPrompt(level, scenario, userName);
    
    // Build conversation history
    const conversationHistory = Array.isArray(history) ? history.slice(-10) : []; // Keep last 10 messages for context
    const messages = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory,
      { 
        role: 'user', 
        content: `L'étudiant a dit: "${text}"

Réponds en JSON avec cette structure exacte:
{
  "responseText": "Ta réponse en français (naturelle et encourageante)",
  "pronunciation": "Türkçe okunuş - Fransızca yanıtın Türkçe harflerle nasıl okunacağı (örnek: Bonjour -> Bonşur)",
  "translation": "Türkçe çeviri - Fransızca yanıtının Türkçe çevirisi",
  "explanation": "Explication des erreurs ou points importants (en turc)",
  "corrections": [
    {
      "original": "texte incorrect",
      "corrected": "texte correct",
      "type": "grammar|vocabulary|pronunciation|other",
      "pronunciation": "Doğru halinin Türkçe okunuşu"
    }
  ],
  "newVocabulary": [
    {
      "word": "mot français",
      "translation": "traduction en turc",
      "pronunciation": "Türkçe harflerle okunuş (örnek: merci -> mersi)"
    }
  ],
  "confidenceScore": 0.0-1.0,
  "followUpQuestion": "Une question pour continuer la conversation"
}

IMPORTANT: pronunciation alanlarında Fransızca kelimelerin Türkçe harflerle nasıl okunacağını yaz. IPA değil, sıradan Türkçe okuma.`
      }
    ];

    const completion = await openai.chat.completions.create({
      model: OPENAI_MODEL,
      messages: messages,
      temperature: 0.7,
      response_format: { type: 'json_object' }
    });

    const responseText = completion.choices[0].message.content;
    const parsed = JSON.parse(responseText);
    
    return {
      responseText: parsed.responseText || "Très bien!",
      pronunciation: parsed.pronunciation || "",
      translation: parsed.translation || "",
      explanation: parsed.explanation || "",
      corrections: parsed.corrections || [],
      newVocabulary: parsed.newVocabulary || [],
      confidenceScore: parsed.confidenceScore || 0.8,
      followUpQuestion: parsed.followUpQuestion || "Et toi?"
    };
  } catch (error) {
    console.error('[OpenAI] Error getting structured response:', error.message);
    return {
      responseText: "Désolé, j'ai eu un problème. Peux-tu répéter?",
      pronunciation: "Dezole, şey ü prublem. Pö tü repete?",
      translation: "Üzülüm, bir sorun yaşadım. Tekrar edebilir misin?",
      explanation: "Erreur technique: " + error.message,
      corrections: [],
      newVocabulary: [],
      confidenceScore: 0.0,
      followUpQuestion: "Peux-tu répéter s'il te plaît?"
    };
  }
}

/**
 * Transcribe audio using Whisper API
 */
async function transcribeWhisper(buffer, mimeType = 'audio/webm') {
  if (!openai) {
    return { text: '(Mock transcript) Bonjour, je suis allé au parc hier.' };
  }

  try {
    // Save buffer to temporary file
    const tempDir = path.join(__dirname, '..', '..', 'storage', 'temp');
    try { fs.mkdirSync(tempDir, { recursive: true }); } catch (_) {}
    
    const extension = mimeType.includes('webm') ? 'webm' : 'mp3';
    const tempFile = path.join(tempDir, `${randomUUID()}.${extension}`);
    fs.writeFileSync(tempFile, buffer);

    // Transcribe with Whisper
    const transcription = await openai.audio.transcriptions.create({
      file: fs.createReadStream(tempFile),
      model: 'whisper-1',
      // No fixed language: let Whisper auto-detect (supports TR or FR as needed)
      prompt: 'Transcription d\'une conversation d\'apprentissage (TR ou FR).'
    });

    // Clean up temp file
    try { fs.unlinkSync(tempFile); } catch (_) {}

    return { text: transcription.text || '' };
  } catch (error) {
    console.error('[OpenAI] Error transcribing audio:', error.message);
    return { text: '(Erreur de transcription)' };
  }
}

/**
 * Translate Turkish to French if needed. If input is already French (or other), return unchanged.
 */
async function translateToFrenchIfTurkish(text) {
  if (!text || typeof text !== 'string') return '';
  if (!openai) return text; // Fallback if API key missing

  try {
    const completion = await openai.chat.completions.create({
      model: OPENAI_MODEL,
      messages: [
        { role: 'system', content: 'You are a translation utility. If the user input is Turkish, translate it into natural French preserving meaning and tone. If it is already in French (or another language), return it unchanged.' },
        { role: 'user', content: text }
      ],
      temperature: 0.2
    });
    const out = completion.choices[0]?.message?.content?.trim();
    return out || text;
  } catch (err) {
    console.error('[OpenAI] translateToFrenchIfTurkish error:', err.message);
    return text;
  }
}

/**
 * Generate speech from text using OpenAI TTS
 */
async function generateSpeech(text, voice = 'alloy') {
  if (!openai) {
    return null;
  }

  try {
    const mp3 = await openai.audio.speech.create({
      model: 'tts-1',
      voice: voice,
      input: text,
      speed: 1.0
    });

    const buffer = Buffer.from(await mp3.arrayBuffer());
    return buffer;
  } catch (error) {
    console.error('[OpenAI] Error generating speech:', error.message);
    return null;
  }
}

module.exports = { 
  getStructuredResponse, 
  transcribeWhisper,
  generateSpeech,
  translateToFrenchIfTurkish,
};
