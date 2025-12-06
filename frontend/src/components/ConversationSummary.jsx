import React, { useEffect, useState } from 'react';

export default function ConversationSummary({ conversationId, onClose }) {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (conversationId) {
      fetchSummary();
    }
  }, [conversationId]);

  const fetchSummary = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(
        `${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/conversations/${conversationId}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      if (!response.ok) {
        setSummary(null);
        return;
      }

      const data = await response.json();
      const conv = data?.conversation;
      const messages = Array.isArray(conv?.messages) ? conv.messages : [];
      if (messages.length === 0) {
        setSummary(null);
        return;
      }

      // Compute summary from messages
      const firstTs = new Date(messages[0].timestamp);
      const lastTs = new Date(messages[messages.length - 1].timestamp);
      const durationSec = Math.max(0, Math.round((lastTs - firstTs) / 1000));

      let correctionsCount = 0;
      let newWords = [];
      let totalConfidence = 0;
      let confCount = 0;
      const strengths = new Set();
      const improvements = new Set();

      for (const msg of messages) {
        if (!msg.aiResponseJson) continue;
        const resp = typeof msg.aiResponseJson === 'string' ? JSON.parse(msg.aiResponseJson) : msg.aiResponseJson;
        if (Array.isArray(resp?.corrections)) correctionsCount += resp.corrections.length;
        if (Array.isArray(resp?.newVocabulary)) newWords = newWords.concat(resp.newVocabulary.map(v => ({ word: v.word, translation: v.translation })));
        if (typeof resp?.confidenceScore === 'number') { totalConfidence += resp.confidenceScore; confCount++; }
        if (Array.isArray(resp?.strengths)) resp.strengths.forEach(s => strengths.add(s));
        if (Array.isArray(resp?.improvements)) resp.improvements.forEach(s => improvements.add(s));
      }

      const averageConfidence = confCount > 0 ? totalConfidence / confCount : 0;
      const score = Math.round(averageConfidence * 100);

      setSummary({
        duration: durationSec,
        messageCount: messages.length,
        newWordsCount: newWords.length,
        correctionsCount,
        averageConfidence,
        newWords: newWords.slice(0, 12),
        strengths: Array.from(strengths).slice(0, 6),
        improvements: Array.from(improvements).slice(0, 6),
        score,
      });
    } catch (error) {
      console.error('Failed to compute summary:', error);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getScoreColor = (score) => {
    if (score >= 80) return '#10b981';
    if (score >= 60) return '#f59e0b';
    return '#ef4444';
  };

  if (loading) {
    return (
      <div className="conversation-summary">
        <div className="loading">Özet hazırlanıyor...</div>
      </div>
    );
  }

  if (!summary) {
    return null;
  }

  return (
    <div className="conversation-summary-overlay" onClick={onClose}>
      <div className="conversation-summary" onClick={(e) => e.stopPropagation()}>
        <div className="summary-header">
          <h2>Konuşma Özeti</h2>
          <button onClick={onClose} className="close-button">✕</button>
        </div>

        <div className="summary-score">
          <div className="score-circle" style={{ borderColor: getScoreColor(summary.score) }}>
            <div className="score-value" style={{ color: getScoreColor(summary.score) }}>
              {summary.score}
            </div>
            <div className="score-label">Puan</div>
          </div>
        </div>

        <div className="summary-stats">
          <div className="stat-item">
            <div className="stat-icon"></div>
            <div className="stat-value">{formatDuration(summary.duration)}</div>
            <div className="stat-label">Süre</div>
          </div>
          <div className="stat-item">
            <div className="stat-icon"></div>
            <div className="stat-value">{summary.messageCount}</div>
            <div className="stat-label">Mesaj</div>
          </div>
          <div className="stat-item">
            <div className="stat-icon"></div>
            <div className="stat-value">{summary.newWordsCount}</div>
            <div className="stat-label">Yeni Kelime</div>
          </div>
          <div className="stat-item">
            <div className="stat-icon"></div>
            <div className="stat-value">{summary.correctionsCount}</div>
            <div className="stat-label">Düzeltme</div>
          </div>
        </div>

        <div className="summary-section">
          <h3>✅ Güçlü Yönler</h3>
          <ul className="summary-list success">
            {summary.strengths.map((strength, i) => (
              <li key={i}>{strength}</li>
            ))}
          </ul>
        </div>

        <div className="summary-section">
          <h3>💪 Geliştirilecek Noktalar</h3>
          <ul className="summary-list warning">
            {summary.improvements.map((improvement, i) => (
              <li key={i}>{improvement}</li>
            ))}
          </ul>
        </div>

        {summary.newWords && summary.newWords.length > 0 && (
          <div className="summary-section">
            <h3>📖 Yeni Öğrenilen Kelimeler</h3>
            <div className="new-words-grid">
              {summary.newWords.map((word, i) => (
                <div key={i} className="word-card">
                  <div className="word-french">{word.word}</div>
                  <div className="word-turkish">{word.translation}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="summary-actions">
          <button className="action-button primary">
            🔄 Yeni Kelimeleri Tekrar Et
          </button>
          <button className="action-button secondary">
            📜 Tüm Konuşmayı Gözden Geçir
          </button>
        </div>
      </div>
    </div>
  );
}
