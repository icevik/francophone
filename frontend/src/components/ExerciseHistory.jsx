import React, { useState, useEffect } from 'react';
import '../styles/history.css';

export default function ExerciseHistory({ onRetry, onClose }) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSession, setSelectedSession] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all'); // all | wrong | perfect

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/exercises/history?limit=20`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions || []);
      }
    } catch (e) {
      console.error('Failed to fetch history:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleRetryWrong = (session) => {
    // Extract wrong answers
    const wrongQuestions = session.questions?.filter(q => q.answer && !q.answer.correct) || [];
    if (wrongQuestions.length === 0) {
      alert('Bu oturumda yanlış cevap yok!');
      return;
    }
    
    // Convert to exercises format
    const exercises = wrongQuestions.map(q => ({
      id: q.id,
      type: q.type,
      question: q.prompt,
      options: q.options || [],
      correctAnswer: q.correct,
      explanation: q.explanation,
      topicKey: q.topicKey,
      difficulty: q.difficulty
    }));

    onRetry(exercises, session);
    onClose();
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleString('tr-TR', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const filtered = (sessions || []).filter(s => {
    // filter by chip
    const wrongCount = s.questions?.filter(q => q.answer && !q.answer.correct).length || 0;
    const isPerfect = (s.totalQuestions - s.correctAnswers) === 0;
    if (filter === 'wrong' && wrongCount === 0) return false;
    if (filter === 'perfect' && !isPerfect) return false;
    // filter by query
    const hay = [s.exerciseType, s.level, ...(Array.isArray(s.topics) ? s.topics : [])].join(' ').toLowerCase();
    return hay.includes(query.toLowerCase());
  });

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content history-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>📜 Alıştırma Geçmişi</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          <div className="history-toolbar">
            <div className="history-search">
              <input 
                type="text" 
                placeholder="Tür/Seviye/Konu ara..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="chip-group">
              <button className={`chip ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>Tümü</button>
              <button className={`chip ${filter === 'wrong' ? 'active' : ''}`} onClick={() => setFilter('wrong')}>Yanlış İçeren</button>
              <button className={`chip ${filter === 'perfect' ? 'active' : ''}`} onClick={() => setFilter('perfect')}>Hatasız</button>
            </div>
          </div>

          {loading ? (
            <div className="loading-state">Yükleniyor...</div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">Henüz alıştırma geçmişiniz yok.</div>
          ) : (
            <div className="history-list">
              {filtered.map(session => {
                const wrongCount = session.questions?.filter(q => q.answer && !q.answer.correct).length || 0;
                return (
                  <div key={session.id} className="history-item">
                    <div className="history-header">
                      <div className="history-info">
                        <span className="history-type">{session.exerciseType}</span>
                        <span className="history-level">{session.level || 'N/A'}</span>
                        <span className="history-date">{formatDate(session.completedAt)}</span>
                      </div>
                      <div className="history-score">
                        <span className={`score ${session.score >= 80 ? 'good' : session.score >= 60 ? 'ok' : 'poor'}`}>
                          {Math.round(session.score)}%
                        </span>
                      </div>
                    </div>
                    <div className="history-stats">
                      <span>✅ {session.correctAnswers} doğru</span>
                      <span>❌ {session.totalQuestions - session.correctAnswers} yanlış</span>
                      {session.topics && Array.isArray(session.topics) && session.topics.length > 0 && (
                        <span>📚 {session.topics.join(', ')}</span>
                      )}
                    </div>
                    <div className="history-actions">
                      <button 
                        className="btn-small btn-secondary"
                        onClick={() => setSelectedSession(selectedSession?.id === session.id ? null : session)}
                      >
                        {selectedSession?.id === session.id ? 'Gizle' : 'Detaylar'}
                      </button>
                      {wrongCount > 0 && (
                        <>
                          <button 
                            className="btn-small btn-primary"
                            onClick={() => handleRetryWrong(session)}
                          >
                            Yanlışları Tekrar Et ({wrongCount})
                          </button>
                          <button 
                            className="btn-small btn-ai"
                            onClick={() => onRetry(null, session, true)}
                          >
                            Benzer Sorular Üret
                          </button>
                        </>
                      )}
                    </div>
                    {selectedSession?.id === session.id && (
                      <div className="history-details">
                        <h4>Sorular:</h4>
                        {session.questions?.map((q, idx) => (
                          <div key={q.id} className={`question-detail ${q.answer?.correct ? 'correct' : 'wrong'}`}>
                            <div className="question-number">#{idx + 1}</div>
                            <div className="question-content">
                              <div className="question-text">{q.prompt}</div>
                              <div className="question-answer">
                                <span>Cevabınız: <strong>{q.answer?.userAnswer || 'Boş'}</strong></span>
                                {!q.answer?.correct && (
                                  <span>Doğru: <strong>{q.correct}</strong></span>
                                )}
                              </div>
                            </div>
                            <div className="question-icon">
                              {q.answer?.correct ? '✅' : '❌'}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
