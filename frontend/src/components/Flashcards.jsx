/**
 * * Eski bir müşterim, bu kartların arka planı için #FFFFFF
 * kullandığımda beni arayıp şöyle demişti:
 * "Hocam beyaz olmuş ama çok çiğ duruyor. Bize böyle daha 'elit',
 * daha 'zengin' gösteren bir beyaz lazım. Kırık beyaz değil ama,
 * hani Apple beyazı gibi ama daha sıcak."
 * * Adam haklıymış gibi davranıp hex kodunu değiştirmeden
 *  1 gün sonra arayıp düzelltim dedim.
 * "Hah! İşte şimdi harika oldu, eline sağlık" dedi.
 * * O yüzden bu component'te renklere karışmayın.
 * Müşteri psikolojisi RGB kodlarından daha karmaşıktır.
 * bir şey diyen olursa halletim diyip geçin
 * sanki kodları açıp okuyorlar
 */


import React, { useState, useEffect } from 'react';
import FlashcardCreator from './FlashcardCreator.jsx';
import FlashcardImporter from './FlashcardImporter.jsx';
import QuickDeckGenerator from './QuickDeckGenerator.jsx';
import DeckModal from './DeckModal.jsx';
import '../styles/flashcards.css';

export default function Flashcards() {
  const [cards, setCards] = useState([]);
  const [allCards, setAllCards] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all, due, new, mastered
  const [selectedDeck, setSelectedDeck] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [stats, setStats] = useState(null);
  const [decks, setDecks] = useState([]);
  const [showCreator, setShowCreator] = useState(false);
  const [showImporter, setShowImporter] = useState(false);
  const [showQuickGenerator, setShowQuickGenerator] = useState(false);
  const [selectedDeckModal, setSelectedDeckModal] = useState(null);
  const [viewMode, setViewMode] = useState('study'); // study, browse, quiz
  const [isProcessing, setIsProcessing] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [error, setError] = useState(null);
  const DAILY_GOAL = 20; // default daily review goal

  useEffect(() => {
    fetchFlashcards();
    fetchStats();
    fetchDecks();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [filter, selectedDeck, searchQuery, allCards]);

  const fetchFlashcards = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      if (!token) return;

      const response = await fetch(
        `${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards?filter=all`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      if (response.ok) {
        const data = await response.json();
        setAllCards(data);
        setCards(data);
      }
    } catch (error) {
      console.error('Failed to fetch flashcards:', error);
    } finally {
      setLoading(false);
    }
  };

  const archiveDeck = async () => {
    if (selectedDeck === 'all') return;
    if (!confirm(`"${selectedDeck}" deck'ini arşivlemek istiyor musunuz?`)) return;
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/archive-deck`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ deck: selectedDeck, archived: true })
      });
      if (res.ok) {
        fetchFlashcards();
        fetchStats();
        fetchDecks();
      }
    } catch (e) {
      console.error('Archive deck failed:', e);
    }
  };

  const deleteDeck = async () => {
    if (selectedDeck === 'all') return;
    if (!confirm(`"${selectedDeck}" deck'indeki TÜM kartlar silinecek. Emin misiniz?`)) return;
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/delete-deck`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ deck: selectedDeck })
      });
      if (res.ok) {
        setSelectedDeck('all');
        fetchFlashcards();
        fetchStats();
        fetchDecks();
      }
    } catch (e) {
      console.error('Delete deck failed:', e);
    }
  };

  const fetchStats = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/stats`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (e) {
      console.error('Failed to fetch stats:', e);
    }
  };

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

  const applyFilters = () => {
    let filtered = [...allCards];

    // Filter by status
    if (filter === 'due') {
      filtered = filtered.filter(c => new Date(c.nextReviewAt) <= new Date());
    } else if (filter === 'new') {
      filtered = filtered.filter(c => c.srsLevel === 0);
    } else if (filter === 'mastered') {
      filtered = filtered.filter(c => c.srsLevel >= 5);
    }

    // Filter by deck
    if (selectedDeck && selectedDeck !== 'all') {
      filtered = filtered.filter(c => c.deck === selectedDeck);
    }

    // Search
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(c => 
        c.wordFrench.toLowerCase().includes(query) ||
        c.wordTurkish.toLowerCase().includes(query)
      );
    }

    setCards(filtered);
    setCurrentIndex(0);
    setFlipped(false);
  };

  const handleFlip = () => {
    if (isProcessing) return;
    setFlipped(!flipped);
  };

  const navigateCard = (direction) => {
    if (isProcessing || cards.length === 0) return;
    
    if (direction === 'next' && currentIndex < cards.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setFlipped(false);
    } else if (direction === 'prev' && currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
      setFlipped(false);
    }
  };

  const handleResponse = async (known) => {
    if (cards.length === 0 || isProcessing || !flipped) return;

    const currentCard = cards[currentIndex];
    setIsProcessing(true);
    setError(null);

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(
        `${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/${currentCard.id}/review`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ known })
        }
      );

      if (!response.ok) throw new Error('Review failed');

      // Optimistic update - move to next card immediately
      if (currentIndex < cards.length - 1) {
        setCurrentIndex(currentIndex + 1);
        setFlipped(false);
      } else {
        // All cards reviewed - refresh
        setCurrentIndex(0);
        setFlipped(false);
        await Promise.all([fetchFlashcards(), fetchStats()]);
      }
    } catch (error) {
      console.error('Failed to update card:', error);
      setError('Kart güncellenemedi. Lütfen tekrar deneyin.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCardCreated = (newCard) => {
    setAllCards(prev => [newCard, ...prev]);
    fetchFlashcards();
    fetchStats();
    fetchDecks();
  };

  const deleteCard = async (cardId) => {
    if (!confirm('Bu kartı silmek istediğinize emin misiniz?')) return;
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/${cardId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        fetchFlashcards();
        fetchStats();
      }
    } catch (e) {
      console.error('Failed to delete card:', e);
    }
  };

  const toggleFavorite = async (card) => {
    // Optimistic update
    const updatedCards = allCards.map(c => 
      c.id === card.id ? { ...c, isFavorite: !c.isFavorite } : c
    );
    setAllCards(updatedCards);
    applyFilters();

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/${card.id}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ isFavorite: !card.isFavorite })
      });
      if (!res.ok) {
        // Revert on failure
        setAllCards(allCards);
        applyFilters();
        setError('Favori durumu güncellenemedi.');
      }
    } catch (e) {
      console.error('Failed to toggle favorite:', e);
      setAllCards(allCards);
      applyFilters();
      setError('Favori durumu güncellenemedi.');
    }
  };

  const saveNotes = async (card, notes) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/${card.id}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ notes })
      });
      if (res.ok) {
        fetchFlashcards();
      }
    } catch (e) {
      console.error('Failed to save notes:', e);
    }
  };

  const generateTTS = async (card) => {
    if (audioLoading) return;
    setAudioLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('token');
      console.log('Generating TTS for card:', card.id, card.wordFrench);
      
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/${card.id}/tts`, {
        method: 'POST',
        headers: { 
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        console.error('TTS API error:', res.status, errorData);
        throw new Error(errorData.error || 'TTS generation failed');
      }
      
      const data = await res.json();
      console.log('TTS response:', data);
      
      if (data.flashcard?.audioUrl) {
        const audioUrl = data.flashcard.audioUrl.startsWith('http') 
          ? data.flashcard.audioUrl 
          : `${import.meta.env.VITE_BACKEND_HTTP_URL}${data.flashcard.audioUrl}`;
        
        console.log('Playing audio from:', audioUrl);
        playAudio(audioUrl);
        
        // Update card in state
        const updatedCards = allCards.map(c => 
          c.id === card.id ? { ...c, audioUrl: data.flashcard.audioUrl } : c
        );
        setAllCards(updatedCards);
        applyFilters();
      } else {
        throw new Error('No audio URL in response');
      }
    } catch (e) {
      console.error('Failed to generate TTS:', e);
      setError(`Ses oluşturulamadı: ${e.message}`);
    } finally {
      setAudioLoading(false);
    }
  };

  const playAudio = (audioUrl) => {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.play().catch(err => {
        console.error('Audio playback failed:', err);
        setError('Ses çalınamadı.');
      });
    }
  };

  if (loading) {
    return (
      <div className="flashcards-container">
        <div className="loading">Kelime kartları yükleniyor...</div>
      </div>
    );
  }

  const currentCard = cards[currentIndex];
  const progress = ((currentIndex + 1) / cards.length) * 100;

  // Only flip when clicking on the card background, not on buttons/inputs
  const onCardClick = (e) => {
    if (e.target.tagName === 'BUTTON' || 
        e.target.tagName === 'INPUT' || 
        e.target.tagName === 'TEXTAREA' || 
        e.target.closest('button') || 
        e.target.closest('.card-actions') || 
        e.target.closest('.notes-section') ||
        e.target.closest('.favorite-btn') ||
        e.target.closest('.action-btn') || 
        e.target.closest('.tts-btn')) {
      return;
    }
    handleFlip();
  };

  return (
    <div className="flashcards-page">
      {showCreator && (
        <FlashcardCreator 
          onClose={() => setShowCreator(false)}
          onCardCreated={handleCardCreated}
        />
      )}
      {showImporter && (
        <FlashcardImporter
          onClose={() => setShowImporter(false)}
          onImported={() => { setShowImporter(false); fetchFlashcards(); fetchStats(); }}
        />
      )}

      <div className="flashcards-header">
        <div className="header-top">
          <div className="header-content">
            <h1 className="page-title">📚 Kelime Kartları</h1>
            <p className="page-subtitle">{allCards.length} kelime • {stats?.dueCount || 0} tekrar edilecek</p>
          </div>
          <div className="header-actions">
            <button className="btn-action btn-primary" onClick={() => setShowQuickGenerator(true)}>
              <span className="btn-icon">✨</span>
              <span className="btn-text">Hızlı Deste Oluştur</span>
            </button>
            <button className="btn-action btn-secondary" onClick={() => setShowCreator(true)}>
              <span className="btn-icon">➕</span>
              <span className="btn-text">Tek Kart Ekle</span>
            </button>
            <button className="btn-action btn-secondary" onClick={() => setShowImporter(true)}>
              <span className="btn-icon">📥</span>
              <span className="btn-text">CSV İçe Aktar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Statistics Dashboard */}
      {stats && (
        <div className="stats-section">
          <div className="stats-grid">
            <div className="stat-card stat-primary">
              <div className="stat-icon-wrapper">
                <span className="stat-icon">📊</span>
              </div>
              <div className="stat-info">
                <div className="stat-value">{stats.total || 0}</div>
                <div className="stat-label">Toplam Kart</div>
              </div>
            </div>
            <div className="stat-card stat-new">
              <div className="stat-icon-wrapper">
                <span className="stat-icon">🆕</span>
              </div>
              <div className="stat-info">
                <div className="stat-value">{stats.newCount || 0}</div>
                <div className="stat-label">Yeni</div>
              </div>
            </div>
            <div className="stat-card stat-learning">
              <div className="stat-icon-wrapper">
                <span className="stat-icon">📖</span>
              </div>
              <div className="stat-info">
                <div className="stat-value">{stats.learningCount || 0}</div>
                <div className="stat-label">Öğreniliyor</div>
              </div>
            </div>
            <div className="stat-card stat-mastered">
              <div className="stat-icon-wrapper">
                <span className="stat-icon">✅</span>
              </div>
              <div className="stat-info">
                <div className="stat-value">{stats.masteredCount || 0}</div>
                <div className="stat-label">Öğrenildi</div>
              </div>
            </div>
          </div>
          
          <div className="progress-cards">
            <div className="progress-card">
              <div className="progress-header">
                <span className="progress-icon">🎯</span>
                <span className="progress-title">Günlük Hedef</span>
              </div>
              <div className="progress-bar-wrapper">
                <div className="progress-bar-track">
                  <div className="progress-bar-fill" style={{ width: `${Math.min(100, Math.round(((stats.todayReviews || 0) / DAILY_GOAL) * 100))}%` }}></div>
                </div>
                <div className="progress-text">{stats.todayReviews || 0} / {DAILY_GOAL}</div>
              </div>
            </div>
            
            <div className="progress-card">
              <div className="progress-header">
                <span className="progress-icon">📈</span>
                <span className="progress-title">Son 7 Gün Aktivite</span>
              </div>
              <div className="activity-chart">
                {(stats.last7Days || []).map((d, idx) => (
                  <div key={idx} className="activity-bar" title={`${d.date}: ${d.count} kart`}>
                    <div className="activity-bar-fill" style={{ height: `${Math.min(100, d.count * 10)}%` }}></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filters and Search */}
      {/* Error notification */}
      {error && (
        <div className="error-banner">
          <span className="error-icon">⚠️</span>
          <span>{error}</span>
          <button className="error-close" onClick={() => setError(null)}>✕</button>
        </div>
      )}

      <div className="controls-section">
        <div className="search-wrapper">
          <div className="search-input-group">
            <span className="search-icon">🔍</span>
            <input
              type="text"
              className="search-input"
              placeholder="Kelime ara..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button className="search-clear" onClick={() => setSearchQuery('')}>✕</button>
            )}
          </div>
        </div>

        <div className="filters-wrapper">
          <div className="filter-group">
            <label className="filter-label">Durum:</label>
            <div className="filter-buttons">
              <button 
                className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
                onClick={() => setFilter('all')}
              >
                <span className="filter-icon">📚</span>
                <span>Tümü</span>
              </button>
              <button 
                className={`filter-btn ${filter === 'due' ? 'active' : ''}`}
                onClick={() => setFilter('due')}
              >
                <span className="filter-icon">⏰</span>
                <span>Tekrar Edilecek</span>
              </button>
              <button 
                className={`filter-btn ${filter === 'new' ? 'active' : ''}`}
                onClick={() => setFilter('new')}
              >
                <span className="filter-icon">🆕</span>
                <span>Yeni</span>
              </button>
              <button 
                className={`filter-btn ${filter === 'mastered' ? 'active' : ''}`}
                onClick={() => setFilter('mastered')}
              >
                <span className="filter-icon">✅</span>
                <span>Öğrenildi</span>
              </button>
            </div>
          </div>

        </div>
      </div>

      {/* Deck Cards Grid */}
      {decks.length > 0 && (
        <div className="decks-section">
          <h3 className="section-title">📚 Destelerim</h3>
          <div className="decks-grid">
            {decks.map(deck => {
              const deckCards = allCards.filter(c => c.deck === deck);
              const deckStats = {
                total: deckCards.length,
                new: deckCards.filter(c => c.srsLevel === 0).length,
                learning: deckCards.filter(c => c.srsLevel > 0 && c.srsLevel < 5).length,
                mastered: deckCards.filter(c => c.srsLevel >= 5).length
              };

              return (
                <div 
                  key={deck} 
                  className="deck-card"
                  onClick={() => setSelectedDeckModal(deck)}
                >
                  <div className="deck-card-header">
                    <span className="deck-card-icon">📁</span>
                    <h4 className="deck-card-title">{deck}</h4>
                  </div>
                  <div className="deck-card-stats">
                    <div className="deck-mini-stat">
                      <span className="deck-mini-stat-icon">📊</span>
                      <div className="deck-mini-stat-info">
                        <span className="deck-mini-stat-value">{deckStats.total}</span>
                        <span className="deck-mini-stat-label">Toplam</span>
                      </div>
                    </div>
                    <div className="deck-mini-stat">
                      <span className="deck-mini-stat-icon">🆕</span>
                      <div className="deck-mini-stat-info">
                        <span className="deck-mini-stat-value">{deckStats.new}</span>
                        <span className="deck-mini-stat-label">Yeni</span>
                      </div>
                    </div>
                    <div className="deck-mini-stat">
                      <span className="deck-mini-stat-icon">📖</span>
                      <div className="deck-mini-stat-info">
                        <span className="deck-mini-stat-value">{deckStats.learning}</span>
                        <span className="deck-mini-stat-label">Öğreniliyor</span>
                      </div>
                    </div>
                    <div className="deck-mini-stat">
                      <span className="deck-mini-stat-icon">✅</span>
                      <div className="deck-mini-stat-info">
                        <span className="deck-mini-stat-value">{deckStats.mastered}</span>
                        <span className="deck-mini-stat-label">Öğrenildi</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!selectedDeckModal && null}

      {/* Modals */}
      {showQuickGenerator && (
        <QuickDeckGenerator 
          onClose={() => setShowQuickGenerator(false)}
          onDeckCreated={(data) => {
            console.log('Deck created:', data);
            fetchFlashcards();
            fetchStats();
            fetchDecks();
          }}
        />
      )}

      {showCreator && (
        <FlashcardCreator 
          onClose={() => setShowCreator(false)}
          onCardCreated={handleCardCreated}
        />
      )}

      {showImporter && (
        <FlashcardImporter 
          onClose={() => setShowImporter(false)}
          onImportComplete={() => {
            fetchFlashcards();
            fetchStats();
            fetchDecks();
          }}
        />
      )}

      {selectedDeckModal && (
        <DeckModal 
          deck={selectedDeckModal}
          onClose={() => setSelectedDeckModal(null)}
          onStartStudy={(deck, filterType = 'all') => {
            setSelectedDeck(deck);
            setFilter(filterType);
            setCurrentIndex(0);
            setFlipped(false);
          }}
        />
      )}
    </div>
  );
}
