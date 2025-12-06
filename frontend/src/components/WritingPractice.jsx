import React, { useState } from 'react';

export default function WritingPractice() {
  const [text, setText] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(false);
  const [level, setLevel] = useState('B1');
  const [topic, setTopic] = useState('');

  const topics = [
    { id: 'free', label: 'Serbest Yazma', prompt: '' },
    { id: 'daily', label: 'Günlük Yaşam', prompt: 'Écrivez sur votre journée typique.' },
    { id: 'travel', label: 'Seyahat', prompt: 'Décrivez votre voyage de rêve.' },
    { id: 'opinion', label: 'Görüş', prompt: 'Donnez votre opinion sur un sujet actuel.' },
    { id: 'story', label: 'Hikaye', prompt: 'Racontez une histoire intéressante.' },
    { id: 'letter', label: 'Mektup', prompt: 'Écrivez une lettre à un ami.' }
  ];

  const handleSubmit = async () => {
    if (!text.trim()) return;

    setLoading(true);
    setFeedback(null);

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(
        `${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/writing/check`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ text, level, topic })
        }
      );

      if (response.ok) {
        const data = await response.json();
        setFeedback(data);
      }
    } catch (error) {
      console.error('Failed to check writing:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setText('');
    setFeedback(null);
  };

  const selectedTopic = topics.find(t => t.id === topic) || topics[0];
  const wordCount = text.trim().split(/\s+/).filter(w => w.length > 0).length;

  return (
    <div className="writing-practice">
      <div className="writing-header">
        <h2>✍️ Yazma Pratiği</h2>
        <p className="subtitle">Fransızca yazma becerilerinizi geliştirin</p>
      </div>

      <div className="writing-controls">
        <div className="control-group">
          <label>Seviye:</label>
          <select value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="A1">A1 - Débutant</option>
            <option value="A2">A2 - Élémentaire</option>
            <option value="B1">B1 - Intermédiaire</option>
            <option value="B2">B2 - Intermédiaire avancé</option>
            <option value="C1">C1 - Avancé</option>
            <option value="C2">C2 - Maîtrise</option>
          </select>
        </div>

        <div className="control-group">
          <label>Konu:</label>
          <select value={topic} onChange={(e) => setTopic(e.target.value)}>
            {topics.map(t => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </div>
      </div>

      {selectedTopic.prompt && (
        <div className="writing-prompt">
          <strong>📝 Konu:</strong> {selectedTopic.prompt}
        </div>
      )}

      <div className="writing-area">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Fransızca metninizi buraya yazın..."
          rows={12}
          disabled={loading}
        />
        <div className="writing-meta">
          <span className="word-count">{wordCount} kelime</span>
          <div className="writing-actions">
            <button onClick={handleClear} disabled={loading || !text}>
              🗑️ Temizle
            </button>
            <button 
              onClick={handleSubmit} 
              disabled={loading || !text.trim()}
              className="primary"
            >
              {loading ? '⏳ Kontrol ediliyor...' : '✅ Kontrol Et'}
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="writing-feedback">
          <h3>📊 Geri Bildirim</h3>

          <div className="feedback-score">
            <div className="score-item">
              <div className="score-label">Genel Puan</div>
              <div className="score-value">{Math.round(feedback.overallScore * 100)}%</div>
            </div>
            <div className="score-item">
              <div className="score-label">Gramer</div>
              <div className="score-value">{Math.round(feedback.grammarScore * 100)}%</div>
            </div>
            <div className="score-item">
              <div className="score-label">Kelime Dağarcığı</div>
              <div className="score-value">{Math.round(feedback.vocabularyScore * 100)}%</div>
            </div>
            <div className="score-item">
              <div className="score-label">Akıcılık</div>
              <div className="score-value">{Math.round(feedback.fluencyScore * 100)}%</div>
            </div>
          </div>

          {feedback.correctedText && (
            <div className="feedback-section">
              <h4>✏️ Düzeltilmiş Metin</h4>
              <div className="corrected-text">{feedback.correctedText}</div>
            </div>
          )}

          {feedback.corrections && feedback.corrections.length > 0 && (
            <div className="feedback-section">
              <h4>🔍 Düzeltmeler ({feedback.corrections.length})</h4>
              <div className="corrections-list">
                {feedback.corrections.map((corr, index) => (
                  <div key={index} className="correction-item">
                    <div className="correction-header">
                      <span className="correction-type">{corr.type}</span>
                    </div>
                    <div className="correction-content">
                      <div className="correction-original">
                        <strong>Hatalı:</strong> {corr.original}
                      </div>
                      <div className="correction-fixed">
                        <strong>Doğru:</strong> {corr.corrected}
                      </div>
                      {corr.explanation && (
                        <div className="correction-explanation">
                          <strong>Açıklama:</strong> {corr.explanation}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {feedback.suggestions && feedback.suggestions.length > 0 && (
            <div className="feedback-section">
              <h4>💡 Öneriler</h4>
              <ul className="suggestions-list">
                {feedback.suggestions.map((suggestion, index) => (
                  <li key={index}>{suggestion}</li>
                ))}
              </ul>
            </div>
          )}

          {feedback.vocabulary && feedback.vocabulary.length > 0 && (
            <div className="feedback-section">
              <h4>📚 Kullanılan İyi Kelimeler</h4>
              <div className="vocabulary-tags">
                {feedback.vocabulary.map((word, index) => (
                  <span key={index} className="vocabulary-tag">{word}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
