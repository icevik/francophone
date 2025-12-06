import React, { useState, useEffect } from 'react';
import '../styles/personal-vocabulary.css';

const BACKEND_HTTP_URL = import.meta.env.VITE_BACKEND_HTTP_URL || 'http://localhost:4000';

export default function PersonalVocabulary({ token }) {
  const [words, setWords] = useState([]);
  const [stats, setStats] = useState({ total: 0, averageMastery: 0 });
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMastery, setFilterMastery] = useState('all');
  const [selectedWord, setSelectedWord] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [currentReviewIndex, setCurrentReviewIndex] = useState(0);

  useEffect(() => {
    fetchVocabulary();
  }, [searchTerm, filterMastery]);

  const fetchVocabulary = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (searchTerm) params.append('search', searchTerm);
      if (filterMastery !== 'all') params.append('mastery', filterMastery);
      
      const response = await fetch(
        `${BACKEND_HTTP_URL}/api/v1/analytics/vocabulary?${params}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      
      if (!response.ok) {
        console.error('API yanıtı başarısız:', response.status, response.statusText);
        setWords([]);
        setStats({ total: 0, averageMastery: 0 });
        setLoading(false);
        return;
      }
      
      const data = await response.json();
      console.log('Vocabulary API response:', data);
      setWords(data.words || []);
      setStats(data.stats || { total: 0, averageMastery: 0 });
      setLoading(false);
    } catch (error) {
      console.error('Kelimeler yüklenemedi:', error);
      setWords([]);
      setStats({ total: 0, averageMastery: 0 });
      setLoading(false);
    }
  };

  const handleAddWord = async (wordData) => {
    try {
      const response = await fetch(`${BACKEND_HTTP_URL}/api/v1/analytics/vocabulary`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(wordData)
      });
      
      if (response.ok) {
        setShowAddModal(false);
        fetchVocabulary();
      }
    } catch (error) {
      console.error('Kelime eklenemedi:', error);
    }
  };

  const handleReview = async (wordId, correct) => {
    try {
      const response = await fetch(
        `${BACKEND_HTTP_URL}/api/v1/analytics/vocabulary/${wordId}/review`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ correct })
        }
      );
      
      if (response.ok) {
        // Sonraki kelimeye geç
        if (currentReviewIndex < words.length - 1) {
          setCurrentReviewIndex(currentReviewIndex + 1);
        } else {
          setReviewMode(false);
          setCurrentReviewIndex(0);
          fetchVocabulary();
        }
      }
    } catch (error) {
      console.error('Tekrar kaydedilemedi:', error);
    }
  };

  const getMasteryColor = (mastery) => {
    if (mastery >= 80) return '#48bb78';
    if (mastery >= 60) return '#ed8936';
    if (mastery >= 40) return '#ecc94b';
    return '#f56565';
  };

  const getMasteryLabel = (mastery) => {
    if (mastery >= 80) return 'Mükemmel';
    if (mastery >= 60) return 'İyi';
    if (mastery >= 40) return 'Orta';
    return 'Yeni';
  };

  const getDueWords = () => {
    const now = new Date();
    return words.filter(w => new Date(w.nextReviewAt) <= now);
  };

  if (loading) {
    return (
      <div className="vocabulary-container">
        <div className="loading-spinner">
          <div className="spinner"></div>
          <p>Kelimeler yükleniyor...</p>
        </div>
      </div>
    );
  }

  if (reviewMode && words.length > 0) {
    const currentWord = words[currentReviewIndex];
    const [showAnswer, setShowAnswer] = useState(false);

    return (
      <div className="vocabulary-container">
        <div className="review-mode">
          <div className="review-header">
            <h2>📚 Kelime Tekrarı</h2>
            <div className="review-progress">
              <span>{currentReviewIndex + 1} / {words.length}</span>
              <button 
                className="btn-secondary"
                onClick={() => {
                  setReviewMode(false);
                  setCurrentReviewIndex(0);
                }}
              >
                Çıkış
              </button>
            </div>
          </div>

          <div className="review-card">
            <div className="review-word">
              <h1>{currentWord.word}</h1>
              {currentWord.pronunciation && (
                <p className="pronunciation">[{currentWord.pronunciation}]</p>
              )}
            </div>

            {!showAnswer ? (
              <button 
                className="btn-primary btn-large"
                onClick={() => setShowAnswer(true)}
              >
                Cevabı Göster
              </button>
            ) : (
              <div className="review-answer">
                <div className="translation">
                  <h3>Türkçe:</h3>
                  <p>{currentWord.translation}</p>
                </div>

                {currentWord.context && (
                  <div className="context">
                    <h4>Örnek Cümle:</h4>
                    <p>{currentWord.context}</p>
                  </div>
                )}

                {currentWord.examples && currentWord.examples.length > 0 && (
                  <div className="examples">
                    <h4>Diğer Örnekler:</h4>
                    <ul>
                      {currentWord.examples.map((ex, i) => (
                        <li key={i}>{ex}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="review-buttons">
                  <button 
                    className="btn-wrong"
                    onClick={() => {
                      handleReview(currentWord.id, false);
                      setShowAnswer(false);
                    }}
                  >
                    ❌ Bilmedim
                  </button>
                  <button 
                    className="btn-correct"
                    onClick={() => {
                      handleReview(currentWord.id, true);
                      setShowAnswer(false);
                    }}
                  >
                    ✅ Bildim
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="vocabulary-container">
      <div className="vocabulary-header">
        <div>
          <h1>📖 Kişisel Kelime Listem</h1>
          <p className="subtitle">Öğrendiğiniz kelimeleri takip edin ve tekrar edin</p>
        </div>
        <button className="btn-primary" onClick={() => setShowAddModal(true)}>
          + Yeni Kelime Ekle
        </button>
      </div>

      <div className="vocabulary-stats">
        <div className="stat-card">
          <div className="stat-icon">📚</div>
          <div className="stat-content">
            <div className="stat-value">{stats.total}</div>
            <div className="stat-label">Toplam Kelime</div>
          </div>
        </div>
        
        <div className="stat-card">
          <div className="stat-icon">🎯</div>
          <div className="stat-content">
            <div className="stat-value">{stats.averageMastery}%</div>
            <div className="stat-label">Ortalama Hakimiyet</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">⏰</div>
          <div className="stat-content">
            <div className="stat-value">{getDueWords().length}</div>
            <div className="stat-label">Tekrar Bekleyen</div>
          </div>
        </div>

        {getDueWords().length > 0 && (
          <button 
            className="btn-review"
            onClick={() => {
              setWords(getDueWords());
              setReviewMode(true);
              setCurrentReviewIndex(0);
            }}
          >
            🔄 Tekrar Başlat
          </button>
        )}
      </div>

      <div className="vocabulary-controls">
        <div className="search-box">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor">
            <circle cx="11" cy="11" r="8" strokeWidth="2"/>
            <path d="m21 21-4.35-4.35" strokeWidth="2" strokeLinecap="round"/>
          </svg>
          <input
            type="text"
            placeholder="Kelime ara..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <select 
          value={filterMastery} 
          onChange={(e) => setFilterMastery(e.target.value)}
          className="filter-select"
        >
          <option value="all">Tüm Kelimeler</option>
          <option value="0">Yeni (0-40%)</option>
          <option value="40">Orta (40-60%)</option>
          <option value="60">İyi (60-80%)</option>
          <option value="80">Mükemmel (80-100%)</option>
        </select>
      </div>

      <div className="vocabulary-grid">
        {words.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📝</div>
            <h3>Henüz kelime eklenmemiş</h3>
            <p>Konuşmalarınızdan veya manuel olarak kelime ekleyin</p>
          </div>
        ) : (
          words.map(word => (
            <div 
              key={word.id} 
              className="word-card"
              onClick={() => setSelectedWord(word)}
            >
              <div className="word-card-header">
                <h3>{word.word}</h3>
                <div 
                  className="mastery-badge"
                  style={{ backgroundColor: getMasteryColor(word.mastery) }}
                >
                  {word.mastery}%
                </div>
              </div>

              {word.pronunciation && (
                <p className="word-pronunciation">[{word.pronunciation}]</p>
              )}

              <p className="word-translation">{word.translation}</p>

              {word.context && (
                <p className="word-context">"{word.context}"</p>
              )}

              <div className="word-card-footer">
                <span className="word-difficulty">
                  {'⭐'.repeat(word.difficulty)}
                </span>
                <span className="word-reviews">
                  🔄 {word.timesReviewed} tekrar
                </span>
              </div>

              {word.tags && word.tags.length > 0 && (
                <div className="word-tags">
                  {word.tags.map((tag, i) => (
                    <span key={i} className="tag">{tag}</span>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {showAddModal && (
        <AddWordModal
          onClose={() => setShowAddModal(false)}
          onAdd={handleAddWord}
        />
      )}

      {selectedWord && (
        <WordDetailModal
          word={selectedWord}
          onClose={() => setSelectedWord(null)}
          onReview={handleReview}
        />
      )}
    </div>
  );
}

function AddWordModal({ onClose, onAdd }) {
  const [formData, setFormData] = useState({
    word: '',
    translation: '',
    context: '',
    pronunciation: '',
    difficulty: 3,
    tags: '',
    examples: ''
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onAdd({
      ...formData,
      tags: formData.tags ? formData.tags.split(',').map(t => t.trim()) : null,
      examples: formData.examples ? formData.examples.split('\n').filter(e => e.trim()) : null
    });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Yeni Kelime Ekle</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <form onSubmit={handleSubmit} className="add-word-form">
          <div className="form-group">
            <label>Fransızca Kelime *</label>
            <input
              type="text"
              required
              value={formData.word}
              onChange={(e) => setFormData({...formData, word: e.target.value})}
              placeholder="bonjour"
            />
          </div>

          <div className="form-group">
            <label>Türkçe Anlamı *</label>
            <input
              type="text"
              required
              value={formData.translation}
              onChange={(e) => setFormData({...formData, translation: e.target.value})}
              placeholder="merhaba"
            />
          </div>

          <div className="form-group">
            <label>Telaffuz (IPA)</label>
            <input
              type="text"
              value={formData.pronunciation}
              onChange={(e) => setFormData({...formData, pronunciation: e.target.value})}
              placeholder="bɔ̃ʒuʁ"
            />
          </div>

          <div className="form-group">
            <label>Örnek Cümle</label>
            <input
              type="text"
              value={formData.context}
              onChange={(e) => setFormData({...formData, context: e.target.value})}
              placeholder="Bonjour, comment allez-vous?"
            />
          </div>

          <div className="form-group">
            <label>Zorluk (1-5)</label>
            <input
              type="range"
              min="1"
              max="5"
              value={formData.difficulty}
              onChange={(e) => setFormData({...formData, difficulty: parseInt(e.target.value)})}
            />
            <span>{'⭐'.repeat(formData.difficulty)}</span>
          </div>

          <div className="form-group">
            <label>Etiketler (virgülle ayırın)</label>
            <input
              type="text"
              value={formData.tags}
              onChange={(e) => setFormData({...formData, tags: e.target.value})}
              placeholder="selamlama, günlük"
            />
          </div>

          <div className="form-group">
            <label>Diğer Örnekler (her satıra bir tane)</label>
            <textarea
              rows="3"
              value={formData.examples}
              onChange={(e) => setFormData({...formData, examples: e.target.value})}
              placeholder="Bonjour madame&#10;Bonjour à tous"
            />
          </div>

          <div className="form-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              İptal
            </button>
            <button type="submit" className="btn-primary">
              Ekle
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function WordDetailModal({ word, onClose, onReview }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content word-detail-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{word.word}</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="word-detail-content">
          {word.pronunciation && (
            <p className="detail-pronunciation">[{word.pronunciation}]</p>
          )}

          <div className="detail-section">
            <h3>Türkçe Anlamı</h3>
            <p>{word.translation}</p>
          </div>

          {word.context && (
            <div className="detail-section">
              <h3>Örnek Cümle</h3>
              <p className="context-text">"{word.context}"</p>
            </div>
          )}

          {word.examples && word.examples.length > 0 && (
            <div className="detail-section">
              <h3>Diğer Örnekler</h3>
              <ul>
                {word.examples.map((ex, i) => (
                  <li key={i}>{ex}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="detail-stats">
            <div className="stat-item">
              <span className="stat-label">Hakimiyet:</span>
              <span className="stat-value">{word.mastery}%</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Tekrar Sayısı:</span>
              <span className="stat-value">{word.timesReviewed}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Zorluk:</span>
              <span className="stat-value">{'⭐'.repeat(word.difficulty)}</span>
            </div>
          </div>

          {word.notes && (
            <div className="detail-section">
              <h3>Notlar</h3>
              <p>{word.notes}</p>
            </div>
          )}

          {word.tags && word.tags.length > 0 && (
            <div className="detail-tags">
              {word.tags.map((tag, i) => (
                <span key={i} className="tag">{tag}</span>
              ))}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
}
