import React, { useState, useEffect, useRef } from 'react';
import { socket } from '../api/socket.js';
import Waveform from './Waveform.jsx';
import ModernAudioPlayer from './ModernAudioPlayer.jsx';

export default function ConversationInterface({ level, selectedScenario, user, token }) {
  const [messages, setMessages] = useState([]);
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [stream, setStream] = useState(null);
  const [currentTranscript, setCurrentTranscript] = useState('');
  const [conversationId, setConversationId] = useState(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [isBooting, setIsBooting] = useState(false); // scenario boot overlay
  
  const mediaRecorderRef = useRef(null);
  const messagesEndRef = useRef(null);
  const lastUserMessageRef = useRef(null);
  
  const BACKEND_HTTP_URL = import.meta.env.VITE_BACKEND_HTTP_URL || 'http://localhost:4000';

  // Check if scenario was just launched from Scenarios page
  useEffect(() => {
    const isLaunching = sessionStorage.getItem('scenarioLaunching');
    const launchTime = sessionStorage.getItem('scenarioLaunchTime');
    
    if (isLaunching === 'true' && selectedScenario) {
      // Clear the flag
      sessionStorage.removeItem('scenarioLaunching');
      
      // Show boot overlay immediately since user clicked "Start"
      setIsBooting(true);
      
      // Safety timeout in case events are slow or missing
      const hideTimer = setTimeout(() => setIsBooting(false), 7000);
      return () => clearTimeout(hideTimer);
    }
  }, [selectedScenario]);

  useEffect(() => {
    if (conversationId) {
      loadConversationHistory(conversationId);
    }
  }, [conversationId]);

  const loadConversationHistory = async (convId) => {
    try {
      setIsLoadingHistory(true);
      const response = await fetch(
        `${BACKEND_HTTP_URL}/api/v1/messages?conversationId=${encodeURIComponent(convId)}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      if (response.ok) {
        const data = await response.json();
        const messagesData = Array.isArray(data) ? data : (data.items || []);
        
        // Convert database messages to UI format (both user and AI messages)
        const loadedMessages = [];
        messagesData.forEach(msg => {
          const aiResponse = typeof msg.aiResponseJson === 'string' 
            ? JSON.parse(msg.aiResponseJson) 
            : msg.aiResponseJson;
          
          // Add user message first
          if (msg.userTranscript) {
            loadedMessages.push({
              id: `${msg.id}-user`,
              type: 'user',
              timestamp: new Date(msg.timestamp),
              text: msg.userTranscript,
              audioUrl: msg.userAudioUrl
            });
          }
          
          // Then add AI response
          if (aiResponse) {
            loadedMessages.push({
              id: msg.id,
              type: 'ai',
              timestamp: new Date(msg.timestamp),
              french: aiResponse.responseText || '',
              pronunciation: aiResponse.pronunciation || '',
              turkish: aiResponse.translation || '',
              transcript: msg.userTranscript || '',
              audioUrl: msg.aiAudioUrl,
              corrections: aiResponse.corrections || [],
              vocabulary: aiResponse.newVocabulary || [],
              explanation: aiResponse.explanation || '',
              followUp: aiResponse.followUpQuestion || '',
              confidence: aiResponse.confidenceScore || 0
            });
          }
        });
        
        setMessages(loadedMessages);
      }
    } catch (error) {
      console.error('Failed to load conversation history:', error);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  // Auto-scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Socket event listeners
  useEffect(() => {
    const handleConnect = () => setIsConnected(true);
    const handleDisconnect = () => setIsConnected(false);

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);

    const handleTranscript = (payload) => {
      setCurrentTranscript(payload?.text || '');
      setProcessing(false);
    };

    const handleAiResponse = (payload) => {
      setIsBooting(false);
      sessionStorage.removeItem('scenarioLaunchTime');
      setAiThinking(false);
      setProcessing(false);
      
      const incomingUserText = payload.transcript || currentTranscript;
      const shouldAddUser = !(lastUserMessageRef.current && lastUserMessageRef.current.text === incomingUserText);

      const aiMessage = {
        id: Date.now(),
        type: 'ai',
        timestamp: new Date(),
        french: payload.responseText || '',
        pronunciation: payload.pronunciation || '',
        turkish: payload.translation || '',
        transcript: incomingUserText,
        audioUrl: payload.aiAudioUrl,
        corrections: payload.corrections || [],
        vocabulary: payload.newVocabulary || [],
        explanation: payload.explanation || '',
        followUp: payload.followUpQuestion || '',
        confidence: payload.confidenceScore || 0
      };

      setMessages(prev => {
        let next = prev;
        // If user message was not added yet (voice flow), add it now
        if (shouldAddUser) {
          // Add user message now if it wasn't optimistically added (e.g., voice flow)
          next = [...prev, {
            id: Date.now() - 1,
            type: 'user',
            timestamp: new Date(),
            text: incomingUserText,
            audioUrl: payload.userAudioUrl
          }];
        }
        // Mark last user message as sent
        if (lastUserMessageRef.current) {
          next = next.map(m => (m.id === lastUserMessageRef.current.id ? { ...m, sent: true } : m));
          lastUserMessageRef.current = null;
        }
        return [...next, aiMessage];
      });

      setCurrentTranscript('');

      // Auto-play will be handled by ModernAudioPlayer for the latest AI message
    };

    const handleConversationCreated = ({ conversationId }) => {
      setConversationId(conversationId);
      setIsBooting(false);
      sessionStorage.removeItem('scenarioLaunchTime');
    };

    const handleInitialGreeting = ({ message }) => {
      setIsBooting(false);
      sessionStorage.removeItem('scenarioLaunchTime');
      setMessages([{
        id: Date.now(),
        type: 'ai',
        timestamp: new Date(),
        french: message,
        turkish: '',
        isGreeting: true
      }]);
    };

    socket.on('transcript', handleTranscript);
    socket.on('ai_response', handleAiResponse);
    socket.on('conversation_created', handleConversationCreated);
    socket.on('initial_greeting', handleInitialGreeting);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('transcript', handleTranscript);
      socket.off('ai_response', handleAiResponse);
      socket.off('conversation_created', handleConversationCreated);
      socket.off('initial_greeting', handleInitialGreeting);
    };
  }, [currentTranscript]);

  // Start recording
  const startRecording = async () => {
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setStream(audioStream);
      setRecording(true);
      
      const mr = new MediaRecorder(audioStream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = mr;

      const userId = user?.id || user?.userId;
      
      socket.emit('audio_start', { 
        mimeType: 'audio/webm', 
        level: level,
        userId: userId,
        scenario: selectedScenario?.id || null,
        token: token,
        conversationId: conversationId
      });

      mr.addEventListener('dataavailable', async (event) => {
        if (event.data && event.data.size > 0) {
          const arrayBuffer = await event.data.arrayBuffer();
          socket.emit('audio_chunk', arrayBuffer);
        }
      });

      mr.addEventListener('stop', () => {
        socket.emit('audio_end');
        audioStream.getTracks().forEach((t) => t.stop());
        setStream(null);
        setProcessing(true);
        setAiThinking(true);
      });

      mr.start(250);
    } catch (error) {
      console.error('Failed to start recording:', error);
      alert('Mikrofon erişimi başarısız. Lütfen tarayıcı izinlerini kontrol edin.');
    }
  };

  // Stop recording
  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  // Send text message
  const sendTextMessage = () => {
    if (!textInput.trim()) return;

    const userId = user?.id || user?.userId;

    // Add user message immediately (no pending styling)
    const now = new Date();
    const thisText = textInput;
    setMessages(prev => [...prev, {
      id: now.getTime(),
      type: 'user',
      timestamp: now,
      text: thisText
    }]);
    // remember last message to avoid re-adding when ai_response arrives
    lastUserMessageRef.current = { id: now.getTime(), text: thisText };

    setProcessing(true);
    setAiThinking(true);
    setCurrentTranscript(textInput);

    socket.emit('text_message', {
      text: textInput,
      level,
      scenario: selectedScenario?.id || null,
      userId,
      token,
      conversationId
    });

    setTextInput('');
  };

  // Handle Enter key
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendTextMessage();
    }
  };

  // Determine latest AI message to auto-play its audio
  const lastAiId = [...messages].reverse().find(m => m.type === 'ai')?.id;

  return (
    <div className="conversation-interface">
      {/* Header */}
      <div className="conversation-header-modern">
        <div className="header-info">
          <h2>Fransızca Konuşma Pratiği</h2>
          {selectedScenario && (
            <span className="scenario-tag">{selectedScenario.title}</span>
          )}
          <span className="level-tag">{level} Seviye</span>
        </div>
        <div className={`connection-chip ${isConnected ? 'connected' : 'disconnected'}`} title={isConnected ? 'Bağlı' : 'Bağlantı koptu'}>
          {isConnected ? 'Bağlı' : 'Bağlantı yok'}
        </div>
        {recording && (
          <div className="recording-indicator">
            <span className="pulse-dot"></span>
            <span>Kaydediliyor...</span>
          </div>
        )}
        {processing && !recording && (
          <div className="processing-indicator">
            <span className="spinner"></span>
            <span>İşleniyor...</span>
          </div>
        )}
      </div>

      {/* Messages Area */}
      <div className="messages-container">
        {isBooting && (
          <div className="boot-overlay" role="status" aria-live="polite">
            <div className="boot-card">
              <div className="boot-spinner"></div>
              <div className="boot-title">Senaryo hazırlanıyor...</div>
              {selectedScenario && (
                <div className="boot-subtitle">{selectedScenario.title} için başlangıç ayarlanıyor</div>
              )}
              <ul className="boot-tips">
                <li>Bağlantı doğrulanıyor</li>
                <li>Ön mesaj yükleniyor</li>
                <li>Ses sistemi hazırlanıyor</li>
              </ul>
            </div>
          </div>
        )}
        <div className="chat-body">
        {isLoadingHistory && (
          <div className="loading-history">
            <div className="spinner"></div>
            <span>Konuşma geçmişi yükleniyor...</span>
          </div>
        )}
        {!isLoadingHistory && messages.length === 0 && (
          <div className="welcome-message">
            <div className="welcome-icon"></div>
            <h3>Konuşmaya Başlayın</h3>
            <p>Mikrofon butonuna basarak sesli konuşabilir veya aşağıdaki metin kutusunu kullanarak yazabilirsiniz.</p>
            <div className="tips">
              <div className="tip">AI size Fransızca cevap verir ve Türkçe çevirisini sunar</div>
              <div className="tip">Yeni kelimeler ve düzeltmeler otomatik gösterilir</div>
              <div className="tip">AI'ın sesli yanıtları otomatik çalar</div>
            </div>
          </div>
        )}

        {!isLoadingHistory && messages.map((msg) => (
          <div key={msg.id} className={`message-wrapper ${msg.type}`}>
            {msg.type === 'user' ? (
              <div className="message user-message">
                <div className="user-row">
                  <div className="user-avatar" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                      <path d="M12 12c2.761 0 5-2.239 5-5s-2.239-5-5-5-5 2.239-5 5 2.239 5 5 5zm0 2c-4.337 0-8 2.163-8 4.833V21h16v-2.167C20 16.163 16.337 14 12 14z"/>
                    </svg>
                  </div>
                  <div className="message-content">
                    <p className="message-text">{msg.text}</p>
                    {msg.audioUrl && (
                      <ModernAudioPlayer 
                        src={msg.audioUrl.startsWith('http') ? msg.audioUrl : `${BACKEND_HTTP_URL}${msg.audioUrl}`}
                        compact
                        title="Kullanıcı Kaydı"
                      />
                    )}
                  </div>
                </div>
                <div className="msg-meta">
                  <span className="message-time">{msg.timestamp.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span>
                  {msg.sent && (
                    <span className="sent-check" title="Gönderildi" aria-label="Gönderildi">
                      ✓
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="message ai-message">
                <div className="ai-avatar" aria-hidden="true">
                  🤖
                </div>
                <div className="message-content">
                  {/* Main Response */}
                  <div className="response-main">
                    <p className="french-text">{msg.french}</p>
                    {msg.pronunciation && (
                      <p className="pronunciation-guide">
                        <span className="pronunciation-icon"></span>
                        <strong>Okunuş:</strong> {msg.pronunciation}
                      </p>
                    )}
                    {msg.turkish && (
                      <p className="turkish-translation">
                        <span className="translation-icon"></span>
                        {msg.turkish}
                      </p>
                    )}
                  </div>

                  {/* Audio Player */}
                  {msg.audioUrl && (
                    <div className="audio-player-inline">
                      <ModernAudioPlayer 
                        src={msg.audioUrl.startsWith('http') ? msg.audioUrl : `${BACKEND_HTTP_URL}${msg.audioUrl}`}
                        compact
                        title="AI Yanıtı"
                        autoPlay={msg.id === lastAiId}
                      />
                    </div>
                  )}

                  {/* Corrections */}
                  {msg.corrections && msg.corrections.length > 0 && (
                    <div className="corrections-box">
                      <div className="box-title">Düzeltmeler</div>
                      {msg.corrections.map((correction, idx) => (
                        <div key={idx} className="correction-item">
                          <div className="correction-main">
                            <span className="wrong">{correction.original}</span>
                            <span className="arrow">→</span>
                            <span className="correct">{correction.corrected}</span>
                            <span className="correction-type">({correction.type})</span>
                          </div>
                          {correction.pronunciation && (
                            <div className="correction-pronunciation">
                              <span className="pronunciation-icon"></span>
                              {correction.pronunciation}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Vocabulary */}
                  {msg.vocabulary && msg.vocabulary.length > 0 && (
                    <div className="vocabulary-box">
                      <div className="box-title">Yeni Kelimeler</div>
                      {msg.vocabulary.map((vocab, idx) => (
                        <div key={idx} className="vocab-item">
                          <div className="vocab-word">
                            <strong>{vocab.word}</strong>
                          </div>
                          {vocab.pronunciation && (
                            <div className="vocab-pronunciation">
                              <span className="pronunciation-icon"></span>
                              <strong>Okunuş:</strong> {vocab.pronunciation}
                            </div>
                          )}
                          <div className="vocab-translation">
                            <span className="translation-icon"></span>
                            {vocab.translation}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Explanation */}
                  {msg.explanation && (
                    <div className="explanation-box">
                      <div className="box-title">Açıklama</div>
                      <p>{msg.explanation}</p>
                    </div>
                  )}

                  {/* Follow-up Question */}
                  {msg.followUp && (
                    <div className="followup-box">
                      <div className="box-title">Devam</div>
                      <p>{msg.followUp}</p>
                      <div>
                        <button
                          className="quick-reply-button"
                          onClick={() => setTextInput(msg.followUp)}
                          title="Devam sorusunu kullan"
                        >
                          Cümleyi metin kutusuna al
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Confidence Score */}
                  {msg.confidence > 0 && !msg.isGreeting && (
                    <div className="confidence-bar">
                      <span className="confidence-label">Güven: </span>
                      <div className="confidence-progress">
                        <div 
                          className="confidence-fill" 
                          style={{ width: `${msg.confidence * 100}%` }}
                        ></div>
                      </div>
                      <span className="confidence-value">{Math.round(msg.confidence * 100)}%</span>
                    </div>
                  )}
                </div>
                <div className="message-time">{msg.timestamp.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</div>
              </div>
            )}
          </div>
        ))}

        {aiThinking && (
          <div className="message-wrapper ai">
            <div className="message ai-message ai-thinking">
              <div className="ai-avatar" aria-hidden="true">🤖</div>
              <div className="message-content">
                <div className="typing-indicator" role="status" aria-label="AI yazıyor">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input Area */}
      <div className="input-area">
        {/* Waveform */}
        {recording && (
          <div className="waveform-section">
            <Waveform isRecording={recording} stream={stream} />
          </div>
        )}

        {/* Controls */}
        <div className="input-controls">
          {/* Voice Input */}
          <button
            className={`voice-button ${recording ? 'recording' : ''}`}
            onClick={recording ? stopRecording : startRecording}
            disabled={processing}
            title={recording ? 'Kaydı Durdur' : 'Sesli Konuş'}
          >
            {recording ? '⏹' : '🎤'}
          </button>

          {/* Text Input */}
          <div className="text-input-container">
            <textarea
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Fransızca yazın veya mikrofon butonuna basın..."
              className="text-input"
              rows="1"
              disabled={recording || processing}
            />
          </div>

          {/* Send Button */}
          <button
            className="send-button"
            onClick={sendTextMessage}
            disabled={!textInput.trim() || recording || processing}
            title="Gönder"
          >
            ➤
          </button>

          {/* End Conversation */}
          <button
            className="end-button"
            onClick={() => socket.emit('end_conversation')}
            disabled={recording}
            title="Konuşmayı Bitir"
          >
            Bitir
          </button>
        </div>

        {/* Status */}
        {currentTranscript && (
          <div className="current-transcript">
            <span className="transcript-label">Transkript:</span> {currentTranscript}
          </div>
        )}
      </div>

      {/* ModernAudioPlayer handles audio playback inline */}
    </div>
  );
}
