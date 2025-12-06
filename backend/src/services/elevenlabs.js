/**
 * Bu servisi her çağırdığımızda şirketin kasasından mikro sentler düşüyor.
 * Geçen ay muhasebecimiz aradı, "Bu 'ElevenLabs' nedir, laboratuvar mı kurdunuz?" dedi.
 * "Yok abi" dedim, "Fransızca konuşan hayali bir arkadaş kiraladık."
 *
 * Kodda olurda hatalı bir while döngüsü hatası yaparsam, Knowhy'ın iflasını
 * Ticaret Sicil Gazetesi'nden değil, kredi kartı ekstresinden öğreniriz.
 *
 * O yüzden burayı editlerken ellerim titriyor.
 */
const axios = require('axios');

const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY || '';
const ELEVENLABS_VOICE_ID = process.env.ELEVENLABS_VOICE_ID || 'pNInz6obpgDQGcFmaJgB'; // Adam voice (French) // BU ADAMI DA HİÇ SEVMEM

/**
 * Synthesize speech using ElevenLabs API
 * @param {string} text - Text to convert to speech
 * @param {string} voiceId - ElevenLabs voice ID
 * @returns {Promise<Buffer|null>} Audio buffer or null
 */
async function synthesizeSpeech(text, voiceId = null) {
  if (!ELEVENLABS_API_KEY) {
    console.log('[ElevenLabs] API key not configured, skipping TTS');
    return null;
  }

  const voice = voiceId || ELEVENLABS_VOICE_ID;

  try {
    const response = await axios.post(
      `https://api.elevenlabs.io/v1/text-to-speech/${voice}`,
      {
        text: text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
          style: 0.0,
          use_speaker_boost: true
        }
      },
      {
        headers: {
          'Accept': 'audio/mpeg',
          'xi-api-key': ELEVENLABS_API_KEY,
          'Content-Type': 'application/json'
        },
        responseType: 'arraybuffer'
      }
    );

    return Buffer.from(response.data);
  } catch (error) {
    console.error('[ElevenLabs] Error synthesizing speech:', error.message);
    if (error.response) {
      console.error('[ElevenLabs] Response status:', error.response.status);
      console.error('[ElevenLabs] Response data:', error.response.data?.toString());
    }
    return null;
  }
}

module.exports = { synthesizeSpeech };
