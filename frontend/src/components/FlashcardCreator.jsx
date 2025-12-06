import React, { useState, useEffect } from 'react';

export default function FlashcardCreator({ onClose, onCardCreated }) {
  const [formData, setFormData] = useState({
    wordFrench: '',
    wordTurkish: '',
    exampleSentence: '',
    deck: 'default',
    ipa: '',
    pos: '',
    notes: ''
  });
  const [decks, setDecks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [newDeck, setNewDeck] = useState('');
  const [showNewDeck, setShowNewDeck] = useState(false);

  useEffect(() => {
    fetchDecks();
  }, []);

  const fetchDecks = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/decks`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setDecks(data.decks || []);
      }
    } catch (e) {
      console.error('Failed to fetch decks:', e);
    }
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.wordFrench || !formData.wordTurkish) {
      alert('Fransızca ve Türkçe kelime gerekli');
      return;
    }

    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const deckName = showNewDeck && newDeck ? newDeck : formData.deck;
      
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ...formData, deck: deckName })
      });

      if (res.ok) {
        const data = await res.json();
        onCardCreated(data.flashcard);
        onClose();
      } else {
        alert('Kart oluşturulamadı');
      }
    } catch (e) {
      console.error(e);
      alert('Bir hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content modal-medium flashcard-creator" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>➕ Yeni Kelime Kartı</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="modal-body">
          <form onSubmit={handleSubmit} className="card-form">
            <div className="form-section">
              <label className="form-label">
                <span className="label-text">Fransızca Kelime *</span>
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="Örn: Bonjour"
                value={formData.wordFrench}
                onChange={(e) => handleChange('wordFrench', e.target.value)}
                required
              />
            </div>

            <div className="form-section">
              <label className="form-label">
                <span className="label-text">Türkçe Çeviri *</span>
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="Örn: Merhaba"
                value={formData.wordTurkish}
                onChange={(e) => handleChange('wordTurkish', e.target.value)}
                required
              />
            </div>

            <div className="form-section">
              <label className="form-label">
                <span className="label-text">Örnek Cümle (Opsiyonel)</span>
              </label>
              <textarea
                className="form-textarea"
                rows="3"
                placeholder="Örn: Bonjour, comment allez-vous?"
                value={formData.exampleSentence}
                onChange={(e) => handleChange('exampleSentence', e.target.value)}
              />
            </div>

            <div className="form-row">
              <div className="form-section">
                <label className="form-label">
                  <span className="label-text">IPA (Opsiyonel)</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Örn: bɔ̃.ʒuʁ"
                  value={formData.ipa}
                  onChange={(e) => handleChange('ipa', e.target.value)}
                />
              </div>
              <div className="form-section">
                <label className="form-label">
                  <span className="label-text">Kelime Türü (Opsiyonel)</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Örn: isim, fiil, sıfat"
                  value={formData.pos}
                  onChange={(e) => handleChange('pos', e.target.value)}
                />
              </div>
            </div>

            <div className="form-section">
              <label className="form-label">
                <span className="label-text">Notlar (Opsiyonel)</span>
              </label>
              <textarea
                className="form-textarea"
                rows="2"
                placeholder="Kendine özel notlar..."
                value={formData.notes}
                onChange={(e) => handleChange('notes', e.target.value)}
              />
            </div>

            <div className="form-section">
              <label className="form-label">
                <span className="label-text">Deck</span>
              </label>
              {!showNewDeck ? (
                <div className="deck-selector">
                  <select
                    className="form-select"
                    value={formData.deck}
                    onChange={(e) => handleChange('deck', e.target.value)}
                  >
                    <option value="default">Varsayılan</option>
                    {decks.filter(d => d !== 'default').map(deck => (
                      <option key={deck} value={deck}>{deck}</option>
                    ))}
                  </select>
                  <button 
                    type="button"
                    className="btn-secondary"
                    onClick={() => setShowNewDeck(true)}
                  >
                    + Yeni Deck
                  </button>
                </div>
              ) : (
                <div className="deck-selector">
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Yeni deck adı"
                    value={newDeck}
                    onChange={(e) => setNewDeck(e.target.value)}
                  />
                  <button 
                    type="button"
                    className="btn-secondary"
                    onClick={() => setShowNewDeck(false)}
                  >
                    İptal
                  </button>
                </div>
              )}
            </div>

            <div className="form-actions">
              <button type="button" className="btn-secondary" onClick={onClose}>
                İptal
              </button>
              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? 'Ekleniyor...' : '✓ Kartı Ekle'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
