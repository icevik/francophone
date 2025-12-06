const { randomUUID } = require('crypto');
const path = require('path');
const fs = require('fs');
const { prisma } = require('./db/prisma');
const { transcribeWhisper, getStructuredResponse, generateSpeech, translateToFrenchIfTurkish } = require('./services/openai');
const { synthesizeSpeech } = require('./services/elevenlabs');
const { getConversationSystemPrompt, getScenarioStarter } = require('./services/promptTemplates');
// DISABLED: Gemini kullanılmıyor, sadece OpenAI Realtime API kullanılıyor
// const { setupGeminiLiveHandlers } = require('./services/geminiLiveWebSocket');

module.exports = function attachSocket(io) {
  io.on('connection', (socket) => {
    const sid = socket.id;
    console.log(`[socket] connected: ${sid}`);

    // DISABLED: Gemini Live API handlers
    // setupGeminiLiveHandlers(io, socket);

    socket.on('disconnect', () => {
      console.log(`[socket] disconnected: ${sid}`);
    });

    // Start audio stream
    socket.on('audio_start', async (meta) => {
      socket.data.streamId = randomUUID();
      socket.data.chunks = [];
      socket.data.meta = meta || {};
      socket.data.startTime = Date.now();
      
      // Create conversation if needed
      if (meta.userId && !meta.conversationId) {
        try {
          const conversation = await prisma.conversation.create({
            data: {
              userId: meta.userId,
              title: meta.scenario ? `${meta.scenario} - ${new Date().toLocaleDateString('tr-TR')}` : `Konuşma - ${new Date().toLocaleDateString('tr-TR')}`,
              scenario: meta.scenario || null
            }
          });
          socket.data.meta.conversationId = conversation.id;
          socket.emit('conversation_created', { conversationId: conversation.id });
          
          // Send level-aware and scenario-aware greeting
          const greeting = getScenarioStarter(meta.scenario, meta.level || 'B1');
          socket.emit('initial_greeting', { message: greeting });
        } catch (err) {
          console.error('[socket] Failed to create conversation:', err);
        }
      }
      
      console.log(`[audio] start stream=${socket.data.streamId}`, meta);
      socket.emit('audio_ack', { streamId: socket.data.streamId });
    });

    socket.on('audio_chunk', async (arrayBuffer) => {
      if (!socket.data.streamId) return;
      const buf = Buffer.from(arrayBuffer);
      socket.data.chunks.push(buf);
      socket.emit('audio_progress', { bytes: buf.length, totalChunks: socket.data.chunks.length });
    });

    socket.on('audio_end', async () => {
      const { streamId, chunks = [], meta = {} } = socket.data;
      if (!streamId) return;
      const audioBuffer = Buffer.concat(chunks);
      console.log(`[audio] end stream=${streamId} size=${audioBuffer.length}`);

      // Save audio to disk
      const storageAudio = path.join(__dirname, '..', 'storage', 'audio');
      try { fs.mkdirSync(storageAudio, { recursive: true }); } catch (_) {}
      const filename = `${Date.now()}-${streamId}.webm`;
      const filepath = path.join(storageAudio, filename);
      fs.writeFileSync(filepath, audioBuffer);
      const publicUrl = `/media/audio/${filename}`;

      // STT (auto-detect language)
      const transcript = await transcribeWhisper(audioBuffer, meta.mimeType || 'audio/webm');
      socket.emit('transcript', { text: transcript.text || '' });

      // AI structured response with level and scenario awareness
      const level = meta.level || 'A1';
      const scenario = meta.scenario || null;
      
      // Fetch conversation history from database
      let history = [];
      const conversationId = meta.conversationId || socket.data.meta?.conversationId;
      if (conversationId) {
        try {
          const previousMessages = await prisma.message.findMany({
            where: { conversationId },
            orderBy: { timestamp: 'asc' },
            take: 20
          });
          
          // Convert to chat format for AI
          history = previousMessages.flatMap(msg => {
            const messages = [];
            if (msg.userTranscript) {
              messages.push({ role: 'user', content: msg.userTranscript });
            }
            if (msg.aiResponseJson) {
              const response = typeof msg.aiResponseJson === 'string' 
                ? JSON.parse(msg.aiResponseJson) 
                : msg.aiResponseJson;
              if (response.responseText) {
                messages.push({ role: 'assistant', content: response.responseText });
              }
            }
            return messages;
          });
        } catch (err) {
          console.error('[socket] Failed to fetch conversation history:', err);
        }
      }
      
      // Translate Turkish user text to French if needed, then send to AI
      const userInputForAI = await translateToFrenchIfTurkish(transcript.text || '');
      const ai = await getStructuredResponse(userInputForAI, level, history, scenario, meta.userName);

      // Generate TTS audio (try ElevenLabs first, fallback to OpenAI)
      let aiAudioUrl = null;
      const responseText = ai.responseText || '';
      
      if (responseText) {
        let audioBuffer = await synthesizeSpeech(responseText);
        
        // Fallback to OpenAI TTS if ElevenLabs fails
        if (!audioBuffer) {
          console.log('[socket] ElevenLabs failed, trying OpenAI TTS');
          audioBuffer = await generateSpeech(responseText, 'alloy');
        }
        
        if (audioBuffer) {
          const audioFilename = `${Date.now()}-${randomUUID()}.mp3`;
          const audioPath = path.join(storageAudio, audioFilename);
          fs.writeFileSync(audioPath, audioBuffer);
          aiAudioUrl = `/media/audio/${audioFilename}`;
        }
      }

      // Emit to client
      socket.emit('ai_response', { 
        ...ai, 
        transcript: transcript.text || '', 
        userAudioUrl: publicUrl,
        aiAudioUrl: aiAudioUrl
      });

      // Persistence
      const persistConversationId = meta.conversationId || socket.data.meta?.conversationId;
      if (persistConversationId && typeof persistConversationId === 'string') {
        try {
          await prisma.message.create({
            data: {
              conversationId: persistConversationId,
              sender: 'AI',
              userAudioUrl: publicUrl,
              userTranscript: transcript.text || '',
              aiResponseJson: ai,
              aiAudioUrl: aiAudioUrl
            },
          });
          
          // Update user progress
          if (meta.userId) {
            // Award XP for conversation
            const xpEarned = 10 + (ai.corrections?.length || 0) * 2 + (ai.newVocabulary?.length || 0) * 5;
            
            try {
              const { prisma: progressPrisma } = require('./db/prisma');
              let progress = await progressPrisma.userProgress.findUnique({ 
                where: { userId: meta.userId } 
              });
              
              if (!progress) {
                progress = await progressPrisma.userProgress.create({ 
                  data: { userId: meta.userId } 
                });
              }
              
              const newXp = progress.xp + xpEarned;
              const newLevel = Math.floor(newXp / 100) + 1;
              
              await progressPrisma.userProgress.update({
                where: { userId: meta.userId },
                data: {
                  xp: newXp,
                  level: newLevel,
                  wordsLearned: { increment: ai.newVocabulary?.length || 0 },
                  lastActivityDate: new Date()
                }
              });
              
              // Auto-create flashcards from new vocabulary
              if (ai.newVocabulary && ai.newVocabulary.length > 0) {
                for (const vocab of ai.newVocabulary) {
                  await progressPrisma.flashcard.create({
                    data: {
                      userId: meta.userId,
                      wordFrench: vocab.word,
                      wordTurkish: vocab.translation,
                      exampleSentence: transcript.text || '',
                      deck: meta.scenario || 'Conversation',
                      nextReviewAt: new Date()
                    }
                  }).catch(() => {}); // Ignore duplicates
                }
              }
            } catch (progressErr) {
              console.error('[socket] Failed to update progress:', progressErr);
            }
          }
        } catch (e) {
          console.error('[socket] failed to persist message', e);
        }
      }

      // Update streak on conversation completion
      if (meta.userId) {
        try {
          await fetch(`http://localhost:${process.env.PORT || 4000}/api/v1/progress/update-streak`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${meta.token || ''}`
            }
          }).catch(() => {});
        } catch (err) {
          console.log('[socket] Streak update skipped');
        }
      }

      // Cleanup for next stream
      socket.data.streamId = null;
      socket.data.chunks = [];
      socket.data.meta = {};
      socket.data.startTime = null;
    });

    // Handle silence detection
    socket.on('silence_detected', () => {
      console.log('[socket] Silence detected, prompting user');
      socket.emit('prompt_continue', {
        message: 'Êtes-vous toujours là? Voulez-vous continuer?'
      });
    });

    // Handle text messages (no audio)
    socket.on('text_message', async (payload) => {
      try {
        const { text, level = 'A1', scenario = null, userId = null, token = '', conversationId: providedConvId = null } = payload || {};
        if (!text || typeof text !== 'string') return;

        // Create conversation if needed
        let conversationId = providedConvId || socket.data.meta?.conversationId;
        if (!conversationId && userId) {
          try {
            const conversation = await prisma.conversation.create({
              data: {
                userId,
                title: scenario ? `${scenario} - ${new Date().toLocaleDateString('tr-TR')}` : `Konuşma - ${new Date().toLocaleDateString('tr-TR')}`,
                scenario: scenario || null
              }
            });
            conversationId = conversation.id;
            socket.data.meta = { ...(socket.data.meta || {}), conversationId };
            socket.emit('conversation_created', { conversationId });
            const greeting = getScenarioStarter(scenario, level || 'B1');
            socket.emit('initial_greeting', { message: greeting });
          } catch (e) {
            console.error('[socket] Failed to create conversation (text):', e);
          }
        }

        // Fetch conversation history from database
        let history = [];
        if (conversationId) {
          try {
            const previousMessages = await prisma.message.findMany({
              where: { conversationId },
              orderBy: { timestamp: 'asc' },
              take: 20
            });
            
            // Convert to chat format for AI
            history = previousMessages.flatMap(msg => {
              const messages = [];
              if (msg.userTranscript) {
                messages.push({ role: 'user', content: msg.userTranscript });
              }
              if (msg.aiResponseJson) {
                const response = typeof msg.aiResponseJson === 'string' 
                  ? JSON.parse(msg.aiResponseJson) 
                  : msg.aiResponseJson;
                if (response.responseText) {
                  messages.push({ role: 'assistant', content: response.responseText });
                }
              }
              return messages;
            });
          } catch (err) {
            console.error('[socket] Failed to fetch conversation history:', err);
          }
        }
        
        // Translate Turkish input to French if needed, then get AI response
        const userInputForAI = await translateToFrenchIfTurkish(text);
        const ai = await getStructuredResponse(userInputForAI, level, history, scenario, null);

        // Generate TTS audio
        let aiAudioUrl = null;
        const responseText = ai.responseText || '';
        if (responseText) {
          const storageAudio = require('path').join(__dirname, '..', 'storage', 'audio');
          try { require('fs').mkdirSync(storageAudio, { recursive: true }); } catch (_) {}
          let audioBuffer = await synthesizeSpeech(responseText);
          if (!audioBuffer) {
            const { generateSpeech } = require('./services/openai');
            audioBuffer = await generateSpeech(responseText, 'alloy');
          }
          if (audioBuffer) {
            const audioFilename = `${Date.now()}-${randomUUID()}.mp3`;
            const audioPath = require('path').join(storageAudio, audioFilename);
            require('fs').writeFileSync(audioPath, audioBuffer);
            aiAudioUrl = `/media/audio/${audioFilename}`;
          }
        }

        // Emit AI response
        socket.emit('ai_response', { 
          ...ai,
          transcript: text,
          userAudioUrl: null,
          aiAudioUrl
        });

        // Persist
        if (conversationId) {
          try {
            await prisma.message.create({
              data: {
                conversationId,
                sender: 'AI',
                userTranscript: text,
                aiResponseJson: ai,
                aiAudioUrl
              }
            });
          } catch (e) {
            console.error('[socket] failed to persist text message', e);
          }
        }
      } catch (err) {
        console.error('[socket] text_message error:', err);
      }
    });

    // Handle conversation end
    socket.on('end_conversation', async () => {
      const meta = socket.data.meta || {};
      const duration = socket.data.startTime ? Math.floor((Date.now() - socket.data.startTime) / 1000) : 0;
      
      console.log('[socket] Conversation ended', { duration, conversationId: meta.conversationId });
      
      socket.emit('conversation_ended', {
        conversationId: meta.conversationId,
        duration
      });
/*
 * -----------------------------------------------------------------------------
 * GÜNAYDIN TEKNOKENT
 *
 * Saat sabahın 04:12'si. Teknokent'in kapısındaki güvenlik abiye
 * "Kolay gelsin" derken yüzümdeki o yorgun tebessüm ve elimdeki soğuk kahve...
 *
 * 8 kişilik ekibim mışıl mışıl uyuyor. Onların SSK primlerini düşünmekten
 * uyuyamayan ben, bu sayfa da ki kodlara bakıyorum.
 *
 * Şirketi 22 yaşında kurarken "bir şeyler yapacağız" demiştim.
 * Şu an sadece sistemi ayağa kaldırmaya çalışıyoruz.
 *
 * Çalış güzelim. Çalış ki ay sonu maaşları yatıralım.
 * -----------------------------------------------------------------------------
 */
      // Cleanup
      socket.data.streamId = null;
      socket.data.chunks = [];
      socket.data.meta = {};
      socket.data.startTime = null;
    });
  });
};
