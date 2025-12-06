import React, { useState, useEffect } from 'react';

export default function ConversationHistory() {
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchConversations();
  }, []);

  const fetchConversations = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;

      const response = await fetch(
        `${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/conversations`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      if (response.ok) {
        const data = await response.json();
        const normalized = Array.isArray(data)
          ? data
          : Array.isArray(data?.data)
            ? data.data
            : Array.isArray(data?.items)
              ? data.items
              : Array.isArray(data?.conversations)
                ? data.conversations
                : [];
        setConversations(normalized);
      } else {
        setConversations([]);
      }
    } catch (error) {
      console.error('Failed to fetch conversations:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchConversationDetails = async (conversationId) => {
    try {
      const token = localStorage.getItem('token');
      
      // Fetch messages (backend route: GET /api/v1/messages?conversationId=...)
      const messagesResponse = await fetch(
        `${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/messages?conversationId=${encodeURIComponent(conversationId)}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      if (messagesResponse.ok) {
        const messagesData = await messagesResponse.json();
        const normalizedMsgs = Array.isArray(messagesData)
          ? messagesData
          : Array.isArray(messagesData?.data)
            ? messagesData.data
            : Array.isArray(messagesData?.items)
              ? messagesData.items
              : [];
        setMessages(normalizedMsgs);
        
        // Calculate analytics
        calculateAnalytics(normalizedMsgs);
      }

      setSelectedConversation(conversationId);
    } catch (error) {
      console.error('Failed to fetch conversation details:', error);
    }
  };

  const calculateAnalytics = (messages) => {
    const corrections = [];
    const vocabulary = [];
    let totalConfidence = 0;
    let confidenceCount = 0;

    messages.forEach(msg => {
      if (msg.aiResponseJson) {
        const response = typeof msg.aiResponseJson === 'string' 
          ? JSON.parse(msg.aiResponseJson) 
          : msg.aiResponseJson;

        if (response.corrections) {
          corrections.push(...response.corrections);
        }
        if (response.newVocabulary) {
          vocabulary.push(...response.newVocabulary);
        }
        if (response.confidenceScore) {
          totalConfidence += response.confidenceScore;
          confidenceCount++;
        }
      }
    });

    // Group corrections by type
    const correctionsByType = corrections.reduce((acc, corr) => {
      acc[corr.type] = (acc[corr.type] || 0) + 1;
      return acc;
    }, {});

    setAnalytics({
      totalMessages: messages.length,
      totalCorrections: corrections.length,
      correctionsByType,
      vocabularyCount: vocabulary.length,
      averageConfidence: confidenceCount > 0 ? totalConfidence / confidenceCount : 0,
      mostCommonError: Object.keys(correctionsByType).sort((a, b) => 
        correctionsByType[b] - correctionsByType[a]
      )[0] || 'Yok'
    });
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 60) return `${diffMins} dakika önce`;
    if (diffHours < 24) return `${diffHours} saat önce`;
    if (diffDays < 7) return `${diffDays} gün önce`;
    return date.toLocaleDateString('tr-TR');
  };

  const getErrorTypeLabel = (type) => {
    const labels = {
      'grammar': 'Gramer',
      'vocabulary': 'Kelime',
      'pronunciation': 'Telaffuz',
      'grammar_gender_preposition': 'Edat/Cinsiyet',
      'other': 'Diğer'
    };
    return labels[type] || type;
  };

  if (loading) {
    return <div className="loading">Konuşmalar yükleniyor...</div>;
  }

  // Ensure we always render with an array
  const conversationList = Array.isArray(conversations) ? conversations : [];

  return (
    <div className="conversation-history">
      <div className="history-sidebar">
        <h2>Konuşma Geçmişi</h2>
        <div className="conversations-list">
          {conversationList.length === 0 ? (
            <div className="empty-state">
              <p>Henüz konuşma yok</p>
            </div>
          ) : (
            conversationList.map(conv => (
              <div
                key={conv.id}
                className={`conversation-item ${selectedConversation === conv.id ? 'active' : ''}`}
                onClick={() => fetchConversationDetails(conv.id)}
              >
                <div className="conv-icon" aria-hidden="true"></div>
                <div className="conv-info">
                  <div className="conv-title">{conv.title}</div>
                  <div className="conv-meta">
                    <span className="conv-scenario">{conv.scenario || 'Serbest'}</span>
                    <span className="conv-date">{formatDate(conv.createdAt)}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="history-content">
        {!selectedConversation ? (
          <div className="empty-selection">
            <div className="empty-icon" aria-hidden="true"></div>
            <p>Detayları görmek için bir konuşma seçin</p>
          </div>
        ) : (
          <>
            {analytics && (
              <div className="analytics-section">
                <h3>Konuşma Analizi</h3>
                <div className="analytics-grid">
                  <div className="analytics-card">
                    <div className="analytics-value">{analytics.totalMessages}</div>
                    <div className="analytics-label">Mesaj Sayısı</div>
                  </div>
                  <div className="analytics-card">
                    <div className="analytics-value">{analytics.totalCorrections}</div>
                    <div className="analytics-label">Düzeltme</div>
                  </div>
                  <div className="analytics-card">
                    <div className="analytics-value">{analytics.vocabularyCount}</div>
                    <div className="analytics-label">Yeni Kelime</div>
                  </div>
                  <div className="analytics-card">
                    <div className="analytics-value">
                      {Math.round(analytics.averageConfidence * 100)}%
                    </div>
                    <div className="analytics-label">Ortalama Doğruluk</div>
                  </div>
                </div>

                {Object.keys(analytics.correctionsByType).length > 0 && (
                  <div className="error-breakdown">
                    <h4>Hata Dağılımı</h4>
                    <div className="error-bars">
                      {Object.entries(analytics.correctionsByType).map(([type, count]) => (
                        <div key={type} className="error-bar-item">
                          <span className="error-type">{getErrorTypeLabel(type)}</span>
                          <div className="error-bar">
                            <div 
                              className="error-bar-fill" 
                              style={{ 
                                width: `${(count / analytics.totalCorrections) * 100}%` 
                              }}
                            ></div>
                          </div>
                          <span className="error-count">{count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="messages-section">
              <h3>Konuşma Detayları</h3>
              <div className="messages-list">
                {(Array.isArray(messages) ? messages : []).map((msg, index) => (
                  <div key={msg.id} className="message-item">
                    <div className="message-header">
                      <span className="message-sender">
                        {msg.sender === 'USER' ? 'Sen' : 'AI'}
                      </span>
                      <span className="message-time">
                        {new Date(msg.timestamp).toLocaleTimeString('tr-TR')}
                      </span>
                    </div>

                    {msg.userTranscript && (
                      <div className="message-transcript">
                        <strong>Söylenen:</strong> {msg.userTranscript}
                      </div>
                    )}

                    {msg.aiResponseJson && (() => {
                      const response = typeof msg.aiResponseJson === 'string'
                        ? JSON.parse(msg.aiResponseJson)
                        : msg.aiResponseJson;

                      return (
                        <div className="message-response">
                          <div className="response-text">
                            <strong>Yanıt:</strong> {response.responseText}
                          </div>

                          {response.explanation && (
                            <div className="response-explanation">
                              <strong>Açıklama:</strong> {response.explanation}
                            </div>
                          )}

                          {response.corrections && response.corrections.length > 0 && (
                            <div className="response-corrections">
                              <strong>Düzeltmeler:</strong>
                              <ul>
                                {response.corrections.map((corr, i) => (
                                  <li key={i}>
                                    <span className="incorrect">{corr.original}</span> →
                                    <span className="correct">{corr.corrected}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {msg.userAudioUrl && (
                      <audio 
                        controls 
                        src={`${import.meta.env.VITE_BACKEND_HTTP_URL}${msg.userAudioUrl}`}
                        className="message-audio"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
