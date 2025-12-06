import React, { useState, useEffect } from 'react';

export default function QuickDeckGenerator({ onClose, onDeckCreated }) {
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Reset state when the modal mounts
  useEffect(() => {
    setTopic('');
    setError(null);
  }, []);

  // Live validation helper
  const validateTopic = (value) => {
    const t = String(value || '').trim();
    if (!t) return 'Lütfen bir konu girin';
    if (!/\S+\s+\S+/.test(t)) return 'Lütfen en az iki kelimeden oluşan bir konu girin';
    if (t.length < 3) return 'Konu en az 3 karakter olmalıdır';
    if (t.length > 100) return 'Konu 100 karakteri aşmamalıdır';
    return null;
  };
  const inputError = validateTopic(topic);
  const isValidTopic = !inputError;

  const handleGenerate = async () => {
    const trimmedTopic = topic.trim();

    if (!trimmedTopic) {
      setError('Lütfen bir konu girin');
      return;
    }

    if (!/\S+\s+\S+/.test(trimmedTopic)) {
      setError('Lütfen en az iki kelimeden oluşan bir konu girin');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/generate-deck`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ topic: trimmedTopic, count: 20 })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Deste oluşturulamadı');
      }

      const data = await res.json();
      onDeckCreated?.(data);
      onClose?.();
    } catch (e) {
      console.error('Deck generation error:', e);
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const err = validateTopic(topic);
    if (err) {
      setError(err);
      return;
    }
    handleGenerate();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content quick-generator" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>🎯 Hızlı Deste Oluştur</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            <p className="generator-description">
              Çalışmak istediğiniz konuyu yazın, yapay zeka sizin için otomatik olarak 20 kelime kartı oluştursun!
            </p>

            <div className="input-group">
              <label htmlFor="topic">Konu</label>
              <input
                key="topic-input"
                id="topic"
                type="text"
                className="topic-input"
                placeholder="Örn: Fransız Restoranı, Hızlı Seyahat, Hava Durumu Diyalogları..."
                value={topic}
                maxLength={120}
                onChange={(e) => {
                  const newValue = e.target.value;
                  setTopic(newValue);
                  if (error) setError(null);
                }}
               
                disabled={loading}
                autoFocus
                aria-invalid={!!(inputError)}
                aria-describedby="topic-help topic-error"
              />
              <small id="topic-help" className="input-help">En az iki kelime yazın (ör. "Fransız Restoranı").</small>
            </div>

            {(inputError || error) && (
              <div className="error-message" id="topic-error">
                <span className="error-icon">⚠️</span>
                <span>{inputError || error}</span>
              </div>
            )}

            <div className="generator-examples">
              <p className="examples-label">💡 Örnek konular:</p>
              <div className="example-chips">
                {['Fransız Restoranı', 'Havaalanı Diyalogları', 'Günlük Alışveriş', 'Spor Salonu', 'Müzik Aletleri'].map(ex => (
                  <button
                    key={ex}
                    type="button"
                    className="example-chip"
                    onClick={() => { setTopic(ex); if (error) setError(null); }}
                    disabled={loading}
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button className="btn-secondary" type="button" onClick={onClose} disabled={loading}>
              İptal
            </button>
            <button 
              className="btn-primary" 
              type="submit"
              disabled={loading || !isValidTopic}
            >
              {loading ? (
                <>
                  <span className="spinner">⏳</span>
                  <span>Oluşturuluyor...</span>
                </>
              ) : (
                <>
                  <span>✨</span>
                  <span>20 Kart Oluştur</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
