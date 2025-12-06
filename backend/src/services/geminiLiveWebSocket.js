/**
 * Gemini Live API WebSocket Handler
 * Bu servis Gemini Live API ile WebSocket bağlantısını yönetir
 */

const { buildAmelieSystemInstruction } = require('./geminiLive');
const { transcribeWhisper } = require('./openai');
const WebSocket = require('ws');

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_REALTIME_MODEL = process.env.OPENAI_REALTIME_MODEL || 'gpt-realtime';

/**
 * Gemini Live API için WebSocket bağlantı yöneticisi
 * Not: Bu implementasyon @google/generative-ai SDK kullanır
 */
class GeminiLiveSession {
  constructor(io, socket, sessionConfig) {
    this.io = io;
    this.socket = socket;
    this.sessionConfig = sessionConfig;
    this.ws = null; // OpenAI Realtime WebSocket
    this.isActive = false;
    this.audioBuffer = [];
    this.pendingText = '';
  }

  /**
   * Gemini Live API ile bağlantı kur
   */
  async connect() {
    try {
      if (!OPENAI_API_KEY) {
        throw new Error('OPENAI_API_KEY not set');
      }

      const { level, scenario, customTopic } = this.sessionConfig;
      const instructions = buildAmelieSystemInstruction(level, scenario, customTopic);

      const url = `wss://api.openai.com/v1/realtime?model=${encodeURIComponent(OPENAI_REALTIME_MODEL)}`;
      this.ws = new WebSocket(url, {
        headers: {
          'Authorization': `Bearer ${OPENAI_API_KEY}`,
          'OpenAI-Beta': 'realtime=v1'
        }
      });

      this.ws.on('open', () => {
        this.isActive = true;
        // Update session with our persona instructions
        this._send({
          type: 'session.update',
          session: {
            type: 'realtime',
            instructions,
            output_modalities: ['text']
          }
        });

        // Send a greeting response request
        this._send({
          type: 'response.create',
          response: {
            output_modalities: ['text'],
            instructions: 'Greet the user in French according to the persona and ask a simple question.'
          }
        });

        console.log('[OpenAI Realtime] Connected');
        this.socket.emit('gemini_connected', { status: 'connected' });
      });

      this.ws.on('message', (data) => this._handleServerEvent(data));

      this.ws.on('close', () => {
        this.isActive = false;
        this.socket.emit('gemini_disconnected', { status: 'disconnected' });
        console.log('[OpenAI Realtime] Disconnected');
      });

      this.ws.on('error', (err) => {
        console.error('[OpenAI Realtime] Error:', err);
        this.socket.emit('gemini_error', { error: 'OpenAI Realtime bağlantı hatası' });
      });

    } catch (error) {
      console.error('[OpenAI Realtime] Connection error:', error);
      this.socket.emit('gemini_error', { error: 'Bağlantı kurulamadı' });
      throw error;
    }
  }

  /**
   * İlk karşılama mesajını gönder
   */
  async sendInitialGreeting() {
    // Kept for backward compatibility; greeting is sent on connect() via response.create
  }

  /**
   * Kullanıcıdan gelen ses verisini işle
   */
  async processAudioInput(audioData) {
    if (!this.isActive || !this.ws) {
      console.warn('[GeminiLive] Session not active');
      return;
    }

    try {
      // audioData: { audio: base64DataUrl | base64, mimeType }
      const { audio, mimeType } = audioData || {};
      if (!audio) {
        this.socket.emit('gemini_error', { error: 'Ses verisi alınamadı' });
        return;
      }

      // base64 data URL ise prefix'i ayır
      let base64 = audio;
      const commaIdx = base64.indexOf(',');
      if (commaIdx !== -1) {
        base64 = base64.slice(commaIdx + 1);
      }

      const buffer = Buffer.from(base64, 'base64');

      // Whisper ile STT
      const transcriptRes = await transcribeWhisper(buffer, mimeType || 'audio/webm');
      const text = transcriptRes?.text?.trim();

      this.socket.emit('audio_received', {
        status: 'processed',
        bufferSize: buffer.length,
        transcript: text || ''
      });

      // Metin varsa OpenAI Realtime'a gönder ve cevap üret
      if (text) {
        await this.sendTextMessage(text);
      }

    } catch (error) {
      console.error('[GeminiLive] Audio processing error:', error);
      this.socket.emit('gemini_error', { error: 'Ses işlenemedi' });
    }
  }

  /**
   * Metin mesajı gönder ve yanıt al
   */
  async sendTextMessage(text) {
    if (!this.isActive || !this.ws) {
      console.warn('[GeminiLive] Session not active');
      return;
    }

    try {
      // Kullanıcı mesajını UI'da göster
      this.socket.emit('user_message_received', { text });

      // OpenAI Realtime: add user message then create a response
      this._send({
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
          content: [{ type: 'input_text', text }]
        }
      });

      this.pendingText = '';
      this._send({
        type: 'response.create',
        response: {
          output_modalities: ['text']
        }
      });

    } catch (error) {
      console.error('[OpenAI Realtime] Message error:', error);
      this.socket.emit('gemini_error', { error: 'Mesaj gönderilemedi' });
      throw error;
    }
  }

  /**
   * Session'ı sonlandır
   */
  async disconnect() {
    try {
      this.isActive = false;
      this.audioBuffer = [];
      if (this.ws) {
        this.ws.close();
        this.ws = null;
      }
      this.socket.emit('gemini_disconnected', { status: 'disconnected' });
      console.log('[OpenAI Realtime] Session disconnected');
    } catch (error) {
      console.error('[OpenAI Realtime] Disconnect error:', error);
    }
  }

  _send(obj) {
    try {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(obj));
      }
    } catch (e) {
      console.error('[OpenAI Realtime] send error:', e);
    }
  }

  _handleServerEvent(data) {
    try {
      const text = data.toString();
      let evt;
      try { evt = JSON.parse(text); } catch (_) { return; }

      const type = evt.type;
      if (type === 'response.output_text.delta' && evt.delta) {
        this.pendingText += evt.delta;
      }
      if (type === 'response.output_text.done' || type === 'response.done') {
        const out = this.pendingText.trim();
        if (out) {
          this.socket.emit('ai_response', {
            text: out,
            timestamp: new Date().toISOString()
          });
          this.socket.emit('ai_speech', { text: out, language: 'fr-FR' });
        }
        this.pendingText = '';
      }
      if (type === 'error') {
        this.socket.emit('gemini_error', { error: evt?.error?.message || 'Realtime hata' });
      }
    } catch (e) {
      console.error('[OpenAI Realtime] handle event error:', e);
    }
  }
}

/**
 * Socket.io event handler'larını kur
 */
function setupGeminiLiveHandlers(io, socket) {
  let currentSession = null;

  // Yeni session başlat
  socket.on('start_live_session', async (config) => {
    try {
      console.log('[GeminiLive] Starting new session:', config);

      if (currentSession) {
        await currentSession.disconnect();
      }

      currentSession = new GeminiLiveSession(io, socket, config);
      await currentSession.connect();

    } catch (error) {
      console.error('[GeminiLive] Session start error:', error);
      socket.emit('gemini_error', { error: 'Session başlatılamadı' });
    }
  });

  // Ses verisi al
  socket.on('audio_data', async (audioData) => {
    if (currentSession) {
      await currentSession.processAudioInput(audioData);
    }
  });

  // Metin mesajı al
  socket.on('text_message', async (data) => {
    if (currentSession) {
      await currentSession.sendTextMessage(data.text);
    }
  });

  // Session sonlandır
  socket.on('end_live_session', async () => {
    if (currentSession) {
      await currentSession.disconnect();
      currentSession = null;
    }
  });

  // Bağlantı koptuğunda temizlik yap
  socket.on('disconnect', async () => {
    if (currentSession) {
      await currentSession.disconnect();
      currentSession = null;
    }
  });
}

module.exports = {
  GeminiLiveSession,
  setupGeminiLiveHandlers
};
