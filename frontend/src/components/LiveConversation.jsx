import React, { useState, useEffect, useRef } from 'react';
import '../styles/live-conversation.css';
import { socket } from '../api/socket.js';

const BACKEND_HTTP_URL = import.meta.env.VITE_BACKEND_HTTP_URL || 'http://localhost:4000';

export default function LiveConversation({ user, token }) {
  const [step, setStep] = useState('welcome'); // welcome, setup, conversation, summary
  const [scenarios, setScenarios] = useState([]);
  const [levels, setLevels] = useState([]);
  const [selectedScenario, setSelectedScenario] = useState(null);
  const [customTopic, setCustomTopic] = useState('');
  const [selectedLevel, setSelectedLevel] = useState(user?.level || 'B1');
  const [sessionId, setSessionId] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [conversationStarted, setConversationStarted] = useState(false);
  const [duration, setDuration] = useState(0);
  const [keyWords, setKeyWords] = useState([]);
  const [corrections, setCorrections] = useState([]);
  const [summary, setSummary] = useState(null);

  const wsRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioContextRef = useRef(null);
  const timerRef = useRef(null);
  const pcRef = useRef(null);
  const micStreamRef = useRef(null);
  const dcRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const [muted, setMuted] = useState(false);
  const [usingWebRTC, setUsingWebRTC] = useState(false);
  const [connectionError, setConnectionError] = useState(null);
  const [isReconnecting, setIsReconnecting] = useState(false);

  // Disable console logs for this component lifecycle (keep errors)
  useEffect(() => {
    const originalLog = console.log;
    const originalInfo = console.info;
    const originalDebug = console.debug;
    try {
      console.log = () => {};
      console.info = () => {};
      console.debug = () => {};
    } catch (_) {}
    return () => {
      try {
        console.log = originalLog;
        console.info = originalInfo;
        console.debug = originalDebug;
      } catch (_) {}
    };
  }, []);

  // Senaryoları ve seviyeleri yükle
  useEffect(() => {
    fetchScenarios();
    fetchLevels();
  }, []);

  // Zamanlayıcı
  useEffect(() => {
    if (conversationStarted && step === 'conversation') {
      timerRef.current = setInterval(() => {
        setDuration(prev => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };

  }, [conversationStarted, step]);

  // OpenAI Realtime: Ephemeral client secret al ve WebRTC bağlantısı kur
  const startRealtimeWebRTC = async () => {
    try {
      const secretRes = await fetch(`${BACKEND_HTTP_URL}/api/v1/realtime/client-secret`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          level: selectedLevel,
          scenario: selectedScenario,
          customTopic: customTopic || ''
        })
      });
      const secretData = await secretRes.json();
      if (!secretData?.client_secret) throw new Error('Realtime client secret alınamadı');

      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ]
      });
      pcRef.current = pc;

      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
          console.log('[OpenAI Realtime] Remote audio stream bağlandı');
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        console.log('[OpenAI Realtime] Connection state:', state);
        setIsConnected(state === 'connected');

        if (state === 'failed' || state === 'disconnected') {
          setConnectionError('Bağlantı kesildi');
          if (state === 'failed') {
            console.error('[OpenAI Realtime] Bağlantı başarısız oldu');
          }
        } else if (state === 'connected') {
          setConnectionError(null);
          setIsReconnecting(false);
        }
      };

      pc.oniceconnectionstatechange = () => {
        console.log('[OpenAI Realtime] ICE connection state:', pc.iceConnectionState);
      };

      const dc = pc.createDataChannel('oai-events');
      dcRef.current = dc;

      const mic = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 24000
        }
      });
      micStreamRef.current = mic;

      // Mikrofon track'lerini WebRTC'ye ekle
      mic.getTracks().forEach(track => {
        console.log('[OpenAI Realtime] Mikrofon track eklendi:', track.label, track.enabled);
        pc.addTrack(track, mic);
      });

      setMuted(false);
      setIsRecording(true);
      console.log('[OpenAI Realtime] Mikrofon aktif, kayıt başladı');

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const baseUrl = 'https://api.openai.com/v1/realtime';
      const model = 'gpt-4o-realtime-preview-2024-12-17';

      const form = new FormData();
      form.append('sdp', offer.sdp);
      form.append('model', model);

      const resp = await fetch(`${baseUrl}?model=${encodeURIComponent(model)}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${secretData.client_secret}`,
          'Content-Type': 'application/sdp'
        },
        body: offer.sdp
      });

      if (!resp.ok) {
        const txt = await resp.text();
        console.error('[OpenAI Realtime] SDP hatası:', txt);
        throw new Error(`OpenAI Realtime SDP yanıtı alınamadı: ${txt}`);
      }

      const answerSdp = await resp.text();
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
      console.log('[OpenAI Realtime] SDP answer ayarlandı');

      setUsingWebRTC(true);

      // WebRTC DataChannel üzerinden OpenAI Realtime event'lerini dinle
      setupRealtimeDataChannel();

      // Socket tabanlı akışı kapatmak istemiyorsak sadece eventleri kullanıyoruz.
      // connectToGeminiLive(); // DISABLED: Gemini kullanılmıyor, sadece OpenAI Realtime API kullanılıyor
    } catch (e) {
      console.error('Realtime WebRTC başlatma hatası:', e);
      setConnectionError(e.message);
      alert(`Canlı konuşma başlatılamadı: ${e.message}\n\nLütfen daha sonra tekrar deneyin.`);
      setConversationStarted(false);
      setStep('setup');
    }
  };

  const fetchScenarios = async () => {
    try {
      const response = await fetch(`${BACKEND_HTTP_URL}/api/v1/live-conversation/scenarios`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      setScenarios(data.scenarios || []);
    } catch (error) {
      console.error('Senaryolar yüklenemedi:', error);
    }
  };

  const fetchLevels = async () => {
    try {
      const response = await fetch(`${BACKEND_HTTP_URL}/api/v1/live-conversation/levels`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      setLevels(data.levels || []);
    } catch (error) {
      console.error('Seviyeler yüklenemedi:', error);
    }
  };

  const handleStartSetup = () => {
    setStep('setup');
  };

  const handleStartConversation = async () => {
    try {
      // Backend'de session oluştur
      const response = await fetch(`${BACKEND_HTTP_URL}/api/v1/live-conversation/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          scenario: selectedScenario,
          customTopic: customTopic || null,
          level: selectedLevel
        })
      });

      const data = await response.json();
      setSessionId(data.sessionId);
      setStep('conversation');
      setConversationStarted(true);

      // OpenAI Realtime WebRTC oturumunu başlat (tam çift yönlü, canlı)
      await startRealtimeWebRTC();
    } catch (error) {
      console.error('Konuşma başlatılamadı:', error);
      alert('Konuşma başlatılırken bir hata oluştu.');
    }
  };

  // OpenAI Realtime DataChannel event handler'ı
  const setupRealtimeDataChannel = () => {
    const dc = dcRef.current;
    if (!dc) return;

    dc.onopen = () => {
      console.log('[OpenAI Realtime] DataChannel açıldı');
      setIsConnected(true);
      setConnectionError(null);

      // Session'u kullanıcı seviyesi ve senaryosu ile yapılandır
      const scenarioText = selectedScenario ? scenarios.find(s => s.id === selectedScenario)?.title : customTopic;
      const sessionInstructions = `You are Amélie, a friendly French language tutor. The user is at ${selectedLevel} level and wants to practice: ${scenarioText || 'general conversation'}. Speak naturally in French, adapt to their level, and gently correct mistakes.`;

      dc.send(JSON.stringify({
        type: 'session.update',
        session: {
          modalities: ['text', 'audio'],
          instructions: sessionInstructions,
          voice: 'alloy',
          input_audio_transcription: {
            model: 'whisper-1'
          },
          turn_detection: {
            type: 'server_vad',
            threshold: 0.5,
            prefix_padding_ms: 300,
            silence_duration_ms: 500
          }
        }
      }));
    };

    dc.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        handleRealtimeEvent(msg);
      } catch (e) {
        console.error('[OpenAI Realtime] DataChannel mesaj parse hatası:', e);
      }
    };

    dc.onclose = () => {
      console.log('[OpenAI Realtime] DataChannel kapandı');
      setIsConnected(false);
    };

    dc.onerror = (err) => {
      console.error('[OpenAI Realtime] DataChannel hatası:', err);
    };
  };

  // OpenAI Realtime event handler
  const handleRealtimeEvent = (event) => {
    const { type } = event;

    // Session başlatıldı
    if (type === 'session.created' || type === 'session.updated') {
      console.log('[OpenAI Realtime] Session hazır:', event.session);

      // Session update tamamlandıktan sonra ilk karşılama mesajını iste
      if (type === 'session.updated' && event.session?.input_audio_transcription?.model === 'whisper-1') {
        const dc = dcRef.current;
        if (dc && dc.readyState === 'open') {
          console.log('[OpenAI Realtime] İlk karşılama mesajı isteniyor...');
          dc.send(JSON.stringify({
            type: 'response.create',
            response: {
              modalities: ['text', 'audio'],
              instructions: 'Greet the user warmly in French and ask how you can help them practice today.'
            }
          }));
        }
      }
    }

    // Kullanıcı ses transcript'i
    if (type === 'conversation.item.input_audio_transcription.completed') {
      const transcript = event.transcript;
      if (transcript) {
        console.log('[OpenAI Realtime] Kullanıcı transcript:', transcript);
        addToTranscript('Sen', transcript);
      }
    }

    // AI yanıt audio transcript'i
    if (type === 'response.audio_transcript.delta') {
      // Gerçek zamanlı streaming (opsiyonel)
    }

    if (type === 'response.audio_transcript.done') {
      const transcript = event.transcript;
      if (transcript) {
        console.log('[OpenAI Realtime] AI transcript:', transcript);
        addToTranscript('Amélie', transcript);
      }
    }

    // Text-only response
    if (type === 'response.text.done') {
      const text = event.text;
      if (text) {
        addToTranscript('Amélie', text);
      }
    }

    // Hata event'leri
    if (type === 'error') {
      console.error('[OpenAI Realtime] Hata:', event.error);
      setConnectionError(event.error?.message || 'Bilinmeyen hata');
    }

    // Rate limit uyarısı
    if (type === 'rate_limits.updated') {
      console.log('[OpenAI Realtime] Rate limits:', event.rate_limits);
    }

    // Conversation item created (kullanıcı mesajı eklendi)
    if (type === 'conversation.item.created') {
      console.log('[OpenAI Realtime] Conversation item created:', event.item);
    }

    // Response started
    if (type === 'response.created') {
      console.log('[OpenAI Realtime] Response created:', event.response);
    }

    // Audio delta (ses akışı)
    if (type === 'response.audio.delta') {
      // Audio chunk alındı (otomatik oynatılıyor)
    }

    // Response tamamlandı
    if (type === 'response.done') {
      console.log('[OpenAI Realtime] Response done');
    }
  };

  /* DISABLED: Gemini kullanılmıyor
  const connectToGeminiLive = () => {
    // Socket.io ile backend'e bağlan
    // Gemini Live session başlat
    socket.emit('start_live_session', {
      level: selectedLevel,
      scenario: selectedScenario,
      customTopic: customTopic || null
    });

    // Event listener'ları kur
    socket.on('gemini_connected', () => {
      console.log('Gemini Live API bağlantısı kuruldu');
      setIsConnected(true);
    });

    socket.on('ai_greeting', (data) => {
      addToTranscript('Amélie', data.text);
    });

    socket.on('ai_response', (data) => {
      addToTranscript('Amélie', data.text);
    });

    socket.on('ai_speech', (data) => {
      // WebRTC aktifken TTS kullanma (çift sesin önüne geçmek için)
      if (!usingWebRTC) speakText(data.text);
    });

    socket.on('user_message_received', (data) => {
      addToTranscript('Sen', data.text);
    });

    socket.on('gemini_error', (data) => {
      console.error('Gemini hatası:', data.error);
      alert(`Hata: ${data.error}`);
    });

    socket.on('gemini_disconnected', () => {
      setIsConnected(false);
    });

    wsRef.current = socket;
  };
  */

  const addToTranscript = (speaker, text) => {
    setTranscript(prev => [...prev, { speaker, text, timestamp: new Date() }]);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Web Audio API ile ses işleme
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
      const source = audioContextRef.current.createMediaStreamSource(stream);

      // MediaRecorder ile kayıt
      mediaRecorderRef.current = new MediaRecorder(stream);
      const audioChunks = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        audioChunks.push(event.data);
      };

      mediaRecorderRef.current.onstop = async () => {
        const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
        // Ses verisini Gemini Live API'ye gönder
        await sendAudioToGemini(audioBlob);
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
    } catch (error) {
      console.error('Mikrofon erişimi reddedildi:', error);
      alert('Mikrofon erişimi için izin gerekli.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);

      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    }
  };

  const sendAudioToGemini = async (audioBlob) => {
    try {
      // Ses dosyasını base64'e çevir
      const reader = new FileReader();
      reader.readAsDataURL(audioBlob);
      reader.onloadend = () => {
        const base64Audio = reader.result;

        // Socket üzerinden ses verisini gönder
        if (wsRef.current) {
          wsRef.current.emit('audio_data', {
            audio: base64Audio,
            mimeType: audioBlob.type
          });
        }
      };
    } catch (error) {
      console.error('Ses gönderme hatası:', error);
    }
  };

  const speakText = (text) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'fr-FR';
    utterance.rate = selectedLevel === 'A1' || selectedLevel === 'A2' ? 0.8 : 1.0;
    window.speechSynthesis.speak(utterance);
  };

  const handleEndConversation = async () => {
    try {
      setConversationStarted(false);

      // WebRTC bağlantısını kapat
      if (pcRef.current) {
        try { pcRef.current.getSenders()?.forEach(s => s.track && s.track.stop()); } catch (_) {}
        try { pcRef.current.close(); } catch (_) {}
        pcRef.current = null;
      }
      if (micStreamRef.current) {
        try { micStreamRef.current.getTracks().forEach(t => t.stop()); } catch (_) {}
        micStreamRef.current = null;
      }
      setIsRecording(false);
      setMuted(false);

      // DataChannel'ı kapat
      if (dcRef.current) {
        try { dcRef.current.close(); } catch (_) {}
        dcRef.current = null;
      }

      /* DISABLED: Gemini event'lerini temizle
      if (wsRef.current) {
        wsRef.current.emit('end_live_session');
        wsRef.current.off('gemini_connected');
        wsRef.current.off('ai_greeting');
        wsRef.current.off('ai_response');
        wsRef.current.off('ai_speech');
        wsRef.current.off('user_message_received');
        wsRef.current.off('gemini_error');
        wsRef.current.off('gemini_disconnected');
      }
      */

      // Konuşmayı sonlandır ve özet al
      const response = await fetch(
        `${BACKEND_HTTP_URL}/api/v1/live-conversation/session/${sessionId}/end`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            transcript: transcript.map(t => `${t.speaker}: ${t.text}`).join('\n'),
            duration,
            keyWords,
            corrections
          })
        }
      );

      const data = await response.json();
      setSummary(data.summary);
      setStep('summary');
    } catch (error) {
      console.error('Konuşma sonlandırılamadı:', error);
    }
  };

  const formatDuration = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // WELCOME SCREEN
  if (step === 'welcome') {
    return (
      <div className="live-conversation-container">
        <div className="welcome-screen">
          <div className="welcome-header">
            <div className="welcome-icon">🎙️</div>
            <h1>Canlı Konuşma Pratiği</h1>
            <p className="welcome-subtitle">
              Yapay zeka destekli Fransızca öğretmeniniz Amélie ile gerçek zamanlı konuşma pratiği yapın
            </p>
          </div>

          <div className="welcome-features">
            <div className="feature-card">
              <div className="feature-icon">🎭</div>
              <h3>Gerçekçi Senaryolar</h3>
              <p>Restoran, otel, alışveriş gibi günlük hayat durumlarında pratik yapın</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">📊</div>
              <h3>Seviyenize Uygun</h3>
              <p>A1'den C2'ye kadar tüm seviyelere uygun içerik</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">💡</div>
              <h3>Anlık Geri Bildirim</h3>
              <p>Hatalarınız nazikçe düzeltilir ve yeni kelimeler öğrenirsiniz</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon">🎯</div>
              <h3>Kişiselleştirilmiş</h3>
              <p>Kendi konularınızı belirleyebilir veya hazır senaryolar kullanabilirsiniz</p>
            </div>
          </div>

          <div className="welcome-tips">
            <h3>💡 İpuçları</h3>
            <ul>
              <li>Çekinmeden konuşun, hatalar öğrenme sürecinin bir parçasıdır</li>
              <li>Anlamadığınız bir yer olursa "Pouvez-vous répéter, s'il vous plaît?" deyin</li>
              <li>Yapay zeka Türkçe de konuşabilmektedir. Eğer hiç bir şey anlamıyorsanız "Türkçe konuş" deyin</li>
              <li>Amélie sizin konuşma tonlamalarınızı, telaffuzlarınızı anlar ve sizi uygun şekilde yönlendirir</li>
              <li>Amélie size yardımcı olmak için burada, gerektiğinde yol gösterecek</li>
            </ul>
          </div>

          <button className="btn-primary btn-large" onClick={handleStartSetup}>
            Başlayalım
          </button>
        </div>
      </div>
    );
  }

  // SETUP SCREEN
  if (step === 'setup') {
    return (
      <div className="live-conversation-container">
        <div className="setup-screen">
          <h2>Konuşma Ayarları</h2>

          <div className="setup-section">
            <h3>1. Seviyenizi Seçin</h3>
            <div className="level-grid">
              {levels.map(level => (
                <button
                  key={level.code}
                  className={`level-card ${selectedLevel === level.code ? 'selected' : ''}`}
                  onClick={() => setSelectedLevel(level.code)}
                >
                  <div className="level-code">{level.code}</div>
                  <div className="level-description">{level.description}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="setup-section">
            <h3>2. Senaryo Seçin</h3>
            <div className="scenario-tabs">
              <button
                className={`tab ${!customTopic ? 'active' : ''}`}
                onClick={() => setCustomTopic('')}
              >
                Hazır Senaryolar
              </button>
              <button
                className={`tab ${customTopic ? 'active' : ''}`}
                onClick={() => {
                  setCustomTopic(' ');
                  setSelectedScenario(null);
                }}
              >
                Serbest Konu
              </button>
            </div>

            {!customTopic ? (
              <div className="scenario-grid">
                {scenarios.map(scenario => (
                  <button
                    key={scenario.id}
                    className={`scenario-card ${selectedScenario === scenario.id ? 'selected' : ''}`}
                    onClick={() => setSelectedScenario(scenario.id)}
                  >
                    <h4>{scenario.title}</h4>
                    <p>{scenario.description}</p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="custom-topic-input">
                <label>Konuşmak istediğiniz konuyu yazın:</label>
                <textarea
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder="Örnek: Paris'te bir sanat galerisini gezerken rehberle sanat hakkında konuşmak istiyorum"
                  rows={4}
                />
              </div>
            )}
          </div>

          <div className="setup-actions">
            <button className="btn-secondary" onClick={() => setStep('welcome')}>
              Geri
            </button>
            <button
              className="btn-primary"
              onClick={handleStartConversation}
              disabled={!selectedLevel || (!selectedScenario && !customTopic.trim())}
            >
              Konuşmayı Başlat
            </button>
          </div>
        </div>
      </div>
    );
  }

  // CONVERSATION SCREEN
  if (step === 'conversation') {
    return (
      <div className="live-conversation-container">
        <div className="conversation-screen">
          <div className="conversation-header">
            <div className="conversation-info">
              <h2>🎙️ Amélie ile Konuşma</h2>
              <div className="conversation-meta">
                <span className="level-badge">{selectedLevel}</span>
                <span className="duration">{formatDuration(duration)}</span>
                <span className={`status ${isConnected ? 'connected' : isReconnecting ? 'reconnecting' : 'disconnected'}`}>
                  {isConnected ? '● Bağlı' : isReconnecting ? '● Yeniden bağlanıyor...' : '○ Bağlı değil'}
                </span>
                {connectionError && (
                  <span className="error-badge" title={connectionError}>⚠️ Hata</span>
                )}
              </div>
            </div>
            <button className="btn-danger" onClick={handleEndConversation}>
              Konuşmayı Bitir
            </button>
          </div>

          <audio ref={remoteAudioRef} autoPlay playsInline />

          <div className="transcript-container">
            {transcript.length === 0 ? (
              <div className="transcript-empty">
                <p>Konuşma başlamak için mikrofon butonuna basın</p>
              </div>
            ) : (
              transcript.map((entry, index) => (
                <div
                  key={index}
                  className={`transcript-entry ${entry.speaker === 'Amélie' ? 'ai' : 'user'}`}
                >
                  <div className="speaker-name">{entry.speaker}</div>
                  <div className="message-bubble">{entry.text}</div>
                  <div className="timestamp">
                    {entry.timestamp.toLocaleTimeString('tr-TR', {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="conversation-controls">
            <button
              className={`mic-button ${!muted ? 'recording' : ''}`}
              onClick={() => {
                if (micStreamRef.current) {
                  const newMutedState = !muted;
                  micStreamRef.current.getAudioTracks().forEach(track => {
                    track.enabled = !newMutedState;
                    console.log('[OpenAI Realtime] Mikrofon track:', track.enabled ? 'aktif' : 'kapalı');
                  });
                  setMuted(newMutedState);
                  setIsRecording(!newMutedState);
                }
              }}
            >
              {!muted ? (
                <>
                  <span className="mic-icon recording-pulse">🎤</span>
                  <span>Kaydı Durdur</span>
                </>
              ) : (
                <>
                  <span className="mic-icon">🔇</span>
                  <span>Kaydı Başlat</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // SUMMARY SCREEN
  if (step === 'summary') {
    return (
      <div className="live-conversation-container">
        <div className="summary-screen">
          <div className="summary-header">
            <div className="summary-icon">🎉</div>
            <h2>Harika İş Çıkardınız!</h2>
            <p>İşte konuşmanızın özeti:</p>
          </div>

          <div className="summary-stats">
            <div className="stat-card">
              <div className="stat-icon">⏱️</div>
              <div className="stat-value">{summary?.duration || formatDuration(duration)}</div>
              <div className="stat-label">Konuşma Süresi</div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">💬</div>
              <div className="stat-value">{transcript.length}</div>
              <div className="stat-label">Mesaj Sayısı</div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">📊</div>
              <div className="stat-value">{selectedLevel}</div>
              <div className="stat-label">Seviye</div>
            </div>
          </div>

          {corrections.length > 0 && (
            <div className="summary-section">
              <h3>✏️ Düzeltmeler</h3>
              <ul className="corrections-list">
                {corrections.map((correction, index) => (
                  <li key={index}>{correction}</li>
                ))}
              </ul>
            </div>
          )}

          {keyWords.length > 0 && (
            <div className="summary-section">
              <h3>📚 Yeni Kelimeler</h3>
              <div className="keywords-grid">
                {keyWords.map((word, index) => (
                  <span key={index} className="keyword-badge">{word}</span>
                ))}
              </div>
            </div>
          )}

          <div className="summary-actions">
            <button className="btn-secondary" onClick={() => {
              setStep('welcome');
              setTranscript([]);
              setDuration(0);
              setKeyWords([]);
              setCorrections([]);
              setSummary(null);
            }}>
              Ana Sayfaya Dön
            </button>
            <button className="btn-primary" onClick={() => {
              setStep('setup');
              setTranscript([]);
              setDuration(0);
              setKeyWords([]);
              setCorrections([]);
              setSummary(null);
            }}>
              Yeni Konuşma Başlat
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
