import React, { useState, useEffect, useRef } from 'react';

export default function DeckModal({ deck, onClose, onStartStudy }) {
  const [deckStats, setDeckStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('overview'); // overview | study
  const [cards, setCards] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [filterType, setFilterType] = useState('all'); // all | due | new
  const [audioLoading, setAudioLoading] = useState(false);
  const [error, setError] = useState(null);
  const [pronunciationTr, setPronunciationTr] = useState('');
  const [hasPlayed, setHasPlayed] = useState(false);
  const audioRef = useRef(null);

  useEffect(() => {
    fetchDeckStats();
  }, [deck]);

  // Reset repeat-listen flag when card or mode changes
  useEffect(() => {
    setHasPlayed(false);
  }, [currentIndex, mode]);

  const fetchDeckStats = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards?deck=${deck}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (res.ok) {
        const cards = await res.json();
        const stats = {
          total: cards.length,
          new: cards.filter(c => c.srsLevel === 0).length,
          learning: cards.filter(c => c.srsLevel > 0 && c.srsLevel < 5).length,
          mastered: cards.filter(c => c.srsLevel >= 5).length,
          due: cards.filter(c => c.nextReviewAt && new Date(c.nextReviewAt) <= new Date()).length
        };
        setDeckStats(stats);
      }
    } catch (e) {
      console.error('Failed to fetch deck stats:', e);
    } finally {
      setLoading(false);
    }
  };

  const fetchDeckCards = async (type = 'all') => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const url = new URL(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards`);
      url.searchParams.set('deck', deck);
      if (type !== 'all') url.searchParams.set('filter', type);
      const res = await fetch(url.toString(), { headers: { 'Authorization': `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        setCards(data);
        setCurrentIndex(0);
        setFlipped(false);
      }
    } catch (e) {
      console.error('Failed to fetch deck cards:', e);
    } finally {
      setLoading(false);
    }
  };

  const startStudy = async (type = 'all') => {
    setFilterType(type);
    await fetchDeckCards(type);
    setMode('study');
  };

  const handleFlip = () => setFlipped(!flipped);

  const handleResponse = async (known) => {
    if (processing || cards.length === 0 || !flipped) return;
    const current = cards[currentIndex];
    setProcessing(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/${current.id}/review`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ known })
      });
      if (res.ok) {
        if (currentIndex < cards.length - 1) {
          setCurrentIndex(currentIndex + 1);
          setFlipped(false);
        } else {
          await fetchDeckStats();
          setMode('overview');
        }
      }
    } catch (e) {
      console.error('Review failed:', e);
    } finally {
      setProcessing(false);
    }
  };

  const currentCard = cards[currentIndex];

  // Only flip when clicking on the card background, not on buttons/inputs
  const onCardClick = (e) => {
    // Check if the click target is a button, input, or inside an interactive element
    if (e.target.tagName === 'BUTTON' || 
        e.target.tagName === 'INPUT' || 
        e.target.tagName === 'TEXTAREA' || 
        e.target.closest('button') || 
        e.target.closest('.card-actions') || 
        e.target.closest('.notes-section') ||
        e.target.closest('.action-btn') || 
        e.target.closest('.tts-btn') ||
        e.target.closest('.audio-btn')) {
      return;
    }
    handleFlip();
  };

  // Fetch Turkish pronunciation when a new card is shown in study mode
  useEffect(() => {
    const fetchPronunciation = async () => {
      if (!currentCard || mode !== 'study') return;
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/${currentCard.id}/pronunciation`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          setPronunciationTr(data.pronunciationTr || '');
        } else {
          setPronunciationTr('');
        }
      } catch (_) {
        setPronunciationTr('');
      }
    };
    fetchPronunciation();
  }, [currentCard?.id, mode]);


  const getAudioUrl = (audioUrl) =>
    audioUrl?.startsWith('http') ? audioUrl : `${import.meta.env.VITE_BACKEND_HTTP_URL}${audioUrl}`;

  const playAudio = async (audioUrl) => {
    try {
      if (!audioUrl || !audioRef.current) return;
      const url = getAudioUrl(audioUrl);
      const el = audioRef.current;
      // Ensure we reset playback reliably
      try { el.pause(); } catch (_) {}
      el.currentTime = 0;
      if (el.src !== url) el.src = url;
      el.preload = 'auto';
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        await playPromise;
      }
      setHasPlayed(true);
    } catch (err) {
      console.warn('Audio playback failed:', err);
      setError('Ses çalınamadı. Lütfen tekrar deneyin.');
    }
  };

  const generateTTS = async (card) => {
    if (!card || audioLoading) return;
    setAudioLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/${card.id}/tts`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('TTS failed');
      const data = await res.json();
      if (data.flashcard?.audioUrl) {
        // update local card audioUrl first
        setCards(prev => prev.map(c => c.id === card.id ? { ...c, audioUrl: data.flashcard.audioUrl } : c));
        // then play
        await playAudio(data.flashcard.audioUrl);
      } else {
        throw new Error('No audio URL returned');
      }
    } catch (e) {
      console.error('TTS error:', e);
      setError('Ses oluşturulamadı. Lütfen tekrar deneyin.');
    } finally {
      setAudioLoading(false);
    }
  };

  const saveNotes = async (card, notes) => {
    try {
      const token = localStorage.getItem('token');
      await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/${card.id}`, {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes })
      });
    } catch (_) {}
  };

  const handleArchive = async () => {
    if (!confirm(`"${deck}" destesini arşivlemek istediğinize emin misiniz?`)) return;
    
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/archive-deck`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ deck, archived: true })
      });

      if (res.ok) {
        onClose();
        window.location.reload(); // Refresh to update deck list
      }
    } catch (e) {
      console.error('Failed to archive deck:', e);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content deck-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>📚 {deck}</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          {/* Hidden audio element for reliable playback */}
          <audio ref={audioRef} style={{ display: 'none' }} />
          {mode === 'overview' ? (
            loading ? (
              <div className="loading-state">Yükleniyor...</div>
            ) : deckStats ? (
              <>
                <div className="deck-stats-grid">
                  <div className="deck-stat-item">
                    <div className="deck-stat-icon">📊</div>
                    <div className="deck-stat-value">{deckStats.total}</div>
                    <div className="deck-stat-label">Toplam Kart</div>
                  </div>
                  <div className="deck-stat-item new">
                    <div className="deck-stat-icon">🆕</div>
                    <div className="deck-stat-value">{deckStats.new}</div>
                    <div className="deck-stat-label">Yeni</div>
                  </div>
                  <div className="deck-stat-item learning">
                    <div className="deck-stat-icon">📖</div>
                    <div className="deck-stat-value">{deckStats.learning}</div>
                    <div className="deck-stat-label">Öğreniliyor</div>
                  </div>
                  <div className="deck-stat-item mastered">
                    <div className="deck-stat-icon">✅</div>
                    <div className="deck-stat-value">{deckStats.mastered}</div>
                    <div className="deck-stat-label">Öğrenildi</div>
                  </div>
                </div>

                {deckStats.due > 0 && (
                  <div className="due-notice">
                    <span className="due-icon">⏰</span>
                    <span><strong>{deckStats.due}</strong> kart tekrar edilmeyi bekliyor!</span>
                  </div>
                )}

                <div className="deck-actions-grid">
                  <button 
                    className="deck-action-btn primary"
                    onClick={() => startStudy('all')}
                    disabled={deckStats.total === 0}
                  >
                    <span className="action-icon">🎯</span>
                    <span className="action-text">Çalışmaya Başla</span>
                  </button>
                  
                  <button 
                    className="deck-action-btn secondary"
                    onClick={() => startStudy('due')}
                    disabled={deckStats.due === 0}
                  >
                    <span className="action-icon">⏰</span>
                    <span className="action-text">Tekrar Et ({deckStats.due})</span>
                  </button>

                  <button 
                    className="deck-action-btn secondary"
                    onClick={() => startStudy('new')}
                    disabled={deckStats.new === 0}
                  >
                    <span className="action-icon">🆕</span>
                    <span className="action-text">Yeni Kartlar ({deckStats.new})</span>
                  </button>

                  <button 
                    className="deck-action-btn danger"
                    onClick={handleArchive}
                  >
                    <span className="action-icon">📦</span>
                    <span className="action-text">Arşivle</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="error-state">Deste bilgileri yüklenemedi</div>
            )
          ) : (
            <>
              <div className="study-progress">
                <div className="progress-info">
                  <span className="progress-label">İlerleme</span>
                  <span className="progress-count">{currentIndex + 1} / {cards.length}</span>
                </div>
                <div className="progress-bar-track">
                  <div className="progress-bar-fill" style={{ width: `${(currentIndex+1) * 100 / (cards.length || 1)}%` }}></div>
                </div>
              </div>

              {error && (
                <div className="error-banner" style={{ marginBottom: '0.75rem' }}>
                  <span className="error-icon">⚠️</span>
                  <span>{error}</span>
                </div>
              )}

              {cards.length > 0 ? (
                <div className={`flashcard-wrapper ${flipped ? 'flipped' : ''}`}>
                  <div className="flashcard">
                    <div className="flashcard-inner">
                      <div className="flashcard-face flashcard-front">
                        <div className="card-content">
                          <div className="card-word">{currentCard.wordFrench}</div>
                        </div>
                      </div>
                      <div className="flashcard-face flashcard-back">
                        <div className="card-content">
                          <div className="card-translation">{currentCard.wordTurkish}</div>
                          <div className="card-meta">
                            {currentCard.ipa && (
                              <div className="card-ipa"><span className="meta-icon">🔊</span>/<span>{currentCard.ipa}</span>/</div>
                            )}
                            {pronunciationTr && (
                              <div className="card-pos"><span className="meta-icon">📣</span>{pronunciationTr}</div>
                            )}
                            {currentCard.pos && (
                              <div className="card-pos"><span className="meta-icon">📝</span>{currentCard.pos}</div>
                            )}
                          </div>
                          {currentCard.exampleSentence && (
                            <div className="card-example">
                              <div className="example-label">Örnek Cümle</div>
                              <div className="example-text">{currentCard.exampleSentence}</div>
                            </div>
                          )}

                          <div className="card-actions">
                            {currentCard.audioUrl ? (
                              <button 
                                className="action-btn audio-btn" 
                                onClick={(e) => { 
                                  e.stopPropagation(); 
                                  playAudio(currentCard.audioUrl); 
                                }}
                                disabled={false}
                              >
                                <span className="btn-icon">🔊</span>
                                <span>{hasPlayed ? 'Tekrar Dinle' : 'Dinle'}</span>
                              </button>
                            ) : (
                              <button 
                                className="action-btn tts-btn" 
                                disabled={audioLoading} 
                                onClick={(e) => { 
                                  e.stopPropagation(); 
                                  generateTTS(currentCard); 
                                }}
                              >
                                <span className="btn-icon">{audioLoading ? '⏳' : '🗣️'}</span>
                                <span>{audioLoading ? 'Oluşturuluyor...' : 'Sesli Söyle'}</span>
                              </button>
                            )}
                          </div>

                          <div className="notes-section" onClick={(e) => e.stopPropagation()}>
                            <label className="notes-label">📌 Notlarım:</label>
                            <textarea
                              className="notes-textarea"
                              placeholder="Buraya not ekleyebilirsin..."
                              defaultValue={currentCard.notes || ''}
                              onBlur={(e) => saveNotes(currentCard, e.target.value)}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="empty-state">Bu filtrede kart bulunamadı.</div>
              )}

              {cards.length > 0 && (
                <div className="flip-button-container">
                  <button 
                    className="flip-card-btn"
                    onClick={handleFlip}
                    disabled={processing}
                  >
                    <span className="flip-icon">{flipped ? '🔄' : '👁️'}</span>
                    <span className="flip-text">{flipped ? 'Ön Yüze Dön' : 'Cevabı Gör'}</span>
                  </button>
                </div>
              )}

              <div className={`response-section ${flipped ? 'visible' : 'hidden'}`}>
                <p className="response-prompt">Bu kartı biliyor musun?</p>
                <div className="response-buttons">
                  <button className="response-btn response-difficult" disabled={processing} onClick={() => handleResponse(false)}>
                    <span className="response-icon">😕</span>
                    <span className="response-text">Tekrar Etmem Gerek</span>
                  </button>
                  <button className="response-btn response-easy" disabled={processing} onClick={() => handleResponse(true)}>
                    <span className="response-icon">✅</span>
                    <span className="response-text">Biliyordum</span>
                  </button>
                </div>
              </div>

              <div className="deck-actions-grid">
                <button className="deck-action-btn secondary" onClick={() => setMode('overview')}>
                  <span className="action-icon">⬅️</span>
                  <span className="action-text">Önizlemeye Dön</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
