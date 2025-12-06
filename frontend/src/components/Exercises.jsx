import React, { useState, useEffect } from 'react';
import ExerciseWizard from './ExerciseWizard.jsx';
import ExerciseHistory from './ExerciseHistory.jsx';
import { showToast } from './Toast.jsx';
import '../styles/exercises.css';

export default function Exercises({ scenario = null }) {
  const [exercises, setExercises] = useState([]);
  const [currentExercise, setCurrentExercise] = useState(null);
  const [userAnswers, setUserAnswers] = useState({});
  const [showResults, setShowResults] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exerciseType, setExerciseType] = useState('fill_blank');
  const [selectedTypes, setSelectedTypes] = useState(['fill_blank']);
  const [knownMode, setKnownMode] = useState('mixed'); // known | unknown | mixed
  const [topicInput, setTopicInput] = useState(''); // comma-separated topics
  const [meta, setMeta] = useState(null);
  const [submissionResult, setSubmissionResult] = useState(null);
  const [level, setLevel] = useState('A1');
  const [count, setCount] = useState(10);
  const [useScenario, setUseScenario] = useState(!!scenario);
  const [showWizard, setShowWizard] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [submittingResults, setSubmittingResults] = useState(false);

  const exerciseTypes = [
    { id: 'fill_blank', label: 'Boşluk Doldurma', icon: '📝' },
    { id: 'multiple_choice', label: 'Çoktan Seçmeli', icon: '✅' },
    { id: 'translation', label: 'Çeviri', icon: '🔄' },
    { id: 'conjugation', label: 'Fiil Çekimi', icon: '🔤' }
  ];

  useEffect(() => {
    // Fetch current user level once
    (async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) return;
        // meta for level/types/topics
        try {
          const metaRes = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/exercises/meta`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (metaRes.ok) {
            const m = await metaRes.json();
            setMeta(m);
            if (m?.level) setLevel(m.level);
          }
        } catch (_) {}
        const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/users/me`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.user?.level) setLevel(data.user.level);
        }
      } catch (e) {
        console.error('Failed to fetch user level:', e);
      }
    })();
  }, []);

  useEffect(() => {
    if (exercises.length === 0) {
      generateExercises();
    }
  }, [selectedTypes.join(','), level, useScenario, knownMode, topicInput, count]);

  const generateExercises = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const scenarioParam = useScenario && scenario ? `&scenario=${encodeURIComponent(scenario)}` : '';
      const typesParam = selectedTypes.length ? `&types=${encodeURIComponent(selectedTypes.join(','))}` : `&type=${exerciseType}`;
      const topics = topicInput.split(',').map(s => s.trim()).filter(Boolean);
      const topicsParam = topics.length ? `&topics=${encodeURIComponent(topics.join(','))}` : '';
      const knownParam = knownMode ? `&knownMode=${encodeURIComponent(knownMode)}` : '';
      const countParam = Number.isFinite(Number(count)) ? `&count=${encodeURIComponent(count)}` : '';
      const url = `${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/exercises/generate?level=${encodeURIComponent(level)}${typesParam}${topicsParam}${knownParam}${scenarioParam}${countParam}`;
      const response = await fetch(url, { headers: { 'Authorization': `Bearer ${token}` } });

      if (response.ok) {
        const data = await response.json();
        setExercises(Array.isArray(data?.exercises) ? data.exercises : []);
        setCurrentExercise(0);
        setUserAnswers({});
        setShowResults(false);
        setSubmissionResult(null);
      } else {
        showToast('Alıştırmalar oluşturulamadı.', 'error');
        setExercises([]);
        setCurrentExercise(null);
      }
    } catch (error) {
      console.error('Failed to generate exercises:', error);
      showToast('Alıştırmalar oluşturulurken hata oluştu.', 'error');
      setExercises([]);
      setCurrentExercise(null);
    } finally {
      setLoading(false);
    }
  };

  const handleAnswer = (questionId, answer) => {
    setUserAnswers({
      ...userAnswers,
      [questionId]: answer
    });
  };

  const checkTextAnswer = (userAnswer, correctAnswer, acceptableAnswers = []) => {
    if (!userAnswer) return false;
    const normalized = (str) => str.toLowerCase().trim().replace(/[.,!?;]/g, '');
    const userNorm = normalized(userAnswer);
    const correctNorm = normalized(correctAnswer);
    if (userNorm === correctNorm) return true;
    return acceptableAnswers.some(acc => normalized(acc) === userNorm);
  };

  const handleSubmit = () => {
    setShowResults(true);
  };

  const handleNext = async () => {
    if (currentExercise < exercises.length - 1) {
      setCurrentExercise(currentExercise + 1);
      setShowResults(false);
    } else {
      // All exercises completed -> submit results
      setSubmittingResults(true);
      setCurrentExercise(null);
      await submitResults();
      setSubmittingResults(false);
    }
  };

  const submitResults = async () => {
    try {
      const token = localStorage.getItem('token');
      const answersArray = exercises.map((ex, idx) => {
        const key = String(ex?.id ?? `q-${idx}`);
        return {
          questionId: ex.id ?? key,
          userAnswer: userAnswers[key],
          correct: userAnswers[key] === ex.correctAnswer
        };
      });
      const topics = topicInput.split(',').map(s => s.trim()).filter(Boolean);
      const payload = {
        exerciseType: selectedTypes.length > 1 ? 'mixed' : (selectedTypes[0] || exerciseType),
        types: selectedTypes,
        topics: topics.length ? topics : undefined,
        level,
        knownMode,
        scenario: useScenario && scenario ? scenario : undefined,
        answers: answersArray,
        exercises: exercises // Send full exercise data for storage
      };
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/exercises/submit`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const data = await res.json();
        setSubmissionResult(data);
      } else {
        showToast('Sonuçlar gönderilemedi.', 'error');
        setSubmissionResult(null);
      }
    } catch (e) {
      console.error('Failed to submit results:', e);
      showToast('Sonuçlar gönderilirken hata oluştu.', 'error');
    }
  };

  const handleWizardStart = (config) => {
    setSelectedTypes(config.types);
    setKnownMode(config.knownMode);
    setLevel(config.level);
    setTopicInput(config.topics.join(', '));
    if (typeof config.count === 'number') setCount(config.count);
    if (config.scenario) setUseScenario(true);
    setShowWizard(false);
    // Trigger generation with new config
    setTimeout(() => generateExercises(), 100);
  };

  const handleRetryWrong = (wrongExercises, session) => {
    if (!wrongExercises || wrongExercises.length === 0) {
      showToast('Yanlış soru bulunamadı!', 'warning');
      return;
    }
    setExercises(wrongExercises);
    setCurrentExercise(0);
    setUserAnswers({});
    setShowResults(false);
    setSubmissionResult(null);
    setShowHistory(false);
  };

  const handleGenerateSimilar = async (session) => {
    if (!session || !session.questions) {
      showToast('Oturum verisi bulunamadı!', 'error');
      return;
    }
    setShowHistory(false);
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const wrongQuestions = session.questions.filter(q => q.answer && !q.answer.correct);
      if (wrongQuestions.length === 0) {
        showToast('Bu oturumda yanlış cevap yok!', 'info');
        setLoading(false);
        return;
      }

      // Extract topics and types from wrong answers
      const topics = [...new Set(wrongQuestions.map(q => q.topicKey).filter(Boolean))];
      const types = [...new Set(wrongQuestions.map(q => q.type).filter(Boolean))];
      const avgDifficulty = Math.round(wrongQuestions.reduce((sum, q) => sum + (q.difficulty || 2), 0) / wrongQuestions.length);

      // Build context for AI
      const mistakeContext = wrongQuestions.map(q => ({
        question: q.prompt,
        userAnswer: q.answer?.userAnswer,
        correctAnswer: q.correct,
        topic: q.topicKey
      }));

      const topicsParam = topics.length ? `&topics=${encodeURIComponent(topics.join(','))}` : '';
      const typesParam = types.length ? `&types=${encodeURIComponent(types.join(','))}` : `&type=${exerciseType}`;
      const url = `${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/exercises/generate?level=${encodeURIComponent(session.level || level)}&count=5${typesParam}${topicsParam}&knownMode=unknown`;
      
      const response = await fetch(url, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (response.ok) {
        const data = await response.json();
        const newExercises = Array.isArray(data?.exercises) ? data.exercises : [];
        if (newExercises.length > 0) {
          setExercises(newExercises);
          setCurrentExercise(0);
          setUserAnswers({});
          setShowResults(false);
          setSubmissionResult(null);
        } else {
          showToast('Benzer sorular üretilemedi.', 'warning');
        }
      } else {
        showToast('Benzer sorular üretilemedi.', 'warning');
      }
    } catch (error) {
      console.error('Failed to generate similar questions:', error);
      showToast('Benzer sorular üretilirken hata oluştu.', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="loading">Alıştırmalar hazırlanıyor...</div>;
  }

  if (currentExercise === null) {
    return (
      <div className="exercises-container">
        {/* Global loading while submitting results and waiting AI analysis */}
        {submittingResults && (
          <div className="results-loading">
            <div className="spinner" />
            <div className="loading-text">Sonuçlar hazırlanıyor… AI analizi yapılıyor</div>
            <div className="loading-sub">Lütfen bekleyin, bu işlem birkaç saniye sürebilir.</div>
          </div>
        )}
        {/* Render modals even in null state so buttons work */}
        {showWizard && (
          <ExerciseWizard 
            onStart={handleWizardStart}
            onClose={() => setShowWizard(false)}
          />
        )}
        {showHistory && (
          <ExerciseHistory 
            onRetry={(exercises, session, generateSimilar) => {
              if (generateSimilar) {
                handleGenerateSimilar(session);
              } else {
                handleRetryWrong(exercises, session);
              }
            }}
            onClose={() => setShowHistory(false)}
          />
        )}

        {submissionResult ? (
          <div className="results-summary">
            <div className="results-header">
              <h3>Sonuçlar</h3>
              <div className="results-actions">
                <button onClick={() => setShowHistory(true)} className="btn-history">Geçmiş</button>
                <button onClick={() => setShowWizard(true)} className="btn-wizard">Sihirbaz</button>
              </div>
            </div>
            <div className="results-grid">
              <div className="results-left-col">
                <div className="score-ring-wrapper">
                  <div className="score-ring">
                    {(() => {
                      const pct = Math.max(0, Math.min(100, submissionResult.score || 0));
                      const radius = 54;
                      const circumference = 2 * Math.PI * radius;
                      const offset = circumference - (pct / 100) * circumference;
                      return (
                        <svg width="160" height="160" viewBox="0 0 140 140">
                          <circle cx="70" cy="70" r={radius} fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="10" />
                          <circle
                            cx="70" cy="70" r={radius}
                            fill="none"
                            stroke="#ffffff"
                            strokeWidth="10"
                            strokeDasharray={`${circumference} ${circumference}`}
                            strokeDashoffset={offset}
                            strokeLinecap="round"
                            transform="rotate(-90 70 70)"
                          />
                          <text x="70" y="78" textAnchor="middle" fontSize="32" fontWeight="900" fill="#ffffff">{pct}%</text>
                        </svg>
                      );
                    })()}
                  </div>
                  <div className="score-message">{submissionResult.feedback}</div>
                </div>
                <div className="results-stats-cards">
                  <div className="stat-card">
                    <div className="stat-card-icon">✅</div>
                    <div className="stat-card-value">{submissionResult.correctAnswers} / {submissionResult.totalQuestions}</div>
                    <div className="stat-card-label">Doğru</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-card-icon">⭐</div>
                    <div className="stat-card-value">{submissionResult.xpEarned}</div>
                    <div className="stat-card-label">XP Kazanıldı</div>
                  </div>
                </div>
              </div>
              
              {/* AI Analysis - Full width below score */}
              <div className="results-analysis">
                <h4>🤖 AI Analizi</h4>
                {submissionResult.analysis ? (
                  <div className="analysis-sections-wrapper">
                    {Array.isArray(submissionResult.analysis.strengths) && submissionResult.analysis.strengths.length > 0 && (
                      <div className="analysis-section">
                        <div className="analysis-section-title">💪 Güçlü Yönler</div>
                        <ul className="analysis-list">
                          {submissionResult.analysis.strengths.map((s, i) => <li key={`st-${i}`}>{s}</li>)}
                        </ul>
                      </div>
                    )}
                    {Array.isArray(submissionResult.analysis.weaknesses) && submissionResult.analysis.weaknesses.length > 0 && (
                      <div className="analysis-section">
                        <div className="analysis-section-title">📉 Zayıf Yönler</div>
                        <ul className="analysis-list">
                          {submissionResult.analysis.weaknesses.map((s, i) => <li key={`wk-${i}`}>{s}</li>)}
                        </ul>
                      </div>
                    )}
                    {Array.isArray(submissionResult.analysis.recommendations) && submissionResult.analysis.recommendations.length > 0 && (
                      <div className="analysis-section">
                        <div className="analysis-section-title">💡 Öneriler</div>
                        <ul className="analysis-list">
                          {submissionResult.analysis.recommendations.map((s, i) => <li key={`rec-${i}`}>{s}</li>)}
                        </ul>
                      </div>
                    )}
                    {Array.isArray(submissionResult.analysis.nextTopics) && submissionResult.analysis.nextTopics.length > 0 && (
                      <div className="analysis-section">
                        <div className="analysis-section-title">📚 Sonraki Konular</div>
                        <ul className="analysis-list">
                          {submissionResult.analysis.nextTopics.map((s, i) => <li key={`nt-${i}`}>{s}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <p>Analiz hazırlanamadı.</p>
                )}
              </div>
              
              {/* Sonraki Adımlar - Full width below */}
              <div className="results-actions-panel">
                <h4>📋 Sonraki Adımlar</h4>
                <div className="results-buttons">
                  <button onClick={generateExercises} className="primary">🔄 Yeni Set Oluştur</button>
                  <button onClick={() => setShowWizard(true)} className="secondary">✨ Sihirbaz</button>
                  <button onClick={() => setShowHistory(true)} className="secondary">📜 Geçmiş</button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="empty-selection">
            <p>Gösterilecek alıştırma bulunamadı.</p>
            <button onClick={generateExercises} className="primary">Yeni Alıştırma Oluştur</button>
          </div>
        )}
      </div>
    );
  }

  const exercise = exercises[currentExercise];
  const questionKey = String(exercise?.id ?? `q-${currentExercise}`);
  const isAnswered = userAnswers[questionKey] !== undefined;
  
  // Check correctness based on exercise type
  const isCorrect = (() => {
    const userAns = userAnswers[questionKey];
    if (!userAns) return false;
    
    if (exercise.type === 'translation' || exercise.type === 'conjugation') {
      return checkTextAnswer(userAns, exercise.correctAnswer, exercise.acceptableAnswers);
    }
    
    return userAns === exercise.correctAnswer;
  })();

  return (
    <div className="exercises-container">
      {showWizard && (
        <ExerciseWizard 
          onStart={handleWizardStart}
          onClose={() => setShowWizard(false)}
        />
      )}
      {showHistory && (
        <ExerciseHistory 
          onRetry={(exercises, session, generateSimilar) => {
            if (generateSimilar) {
              handleGenerateSimilar(session);
            } else {
              handleRetryWrong(exercises, session);
            }
          }}
          onClose={() => setShowHistory(false)}
        />
      )}
      <div className="exercises-header">
        <h2>Alıştırmalar</h2>
        <div className="header-actions">
          <button onClick={() => setShowWizard(true)} className="btn-wizard">
            Sihirbaz
          </button>
          <button onClick={() => setShowHistory(true)} className="btn-history">
            Geçmiş
          </button>
        </div>
        <div className="exercise-type-selector">
          {exerciseTypes.map(type => {
            const active = selectedTypes.includes(type.id);
            return (
              <button
                key={type.id}
                className={active ? 'active' : ''}
                onClick={() => {
                  setExerciseType(type.id);
                  setSelectedTypes(prev => {
                    const has = prev.includes(type.id);
                    if (has) return prev.filter(t => t !== type.id);
                    return [...prev, type.id];
                  });
                }}
              >
                {type.label}
              </button>
            );
          })}
        </div>
        <div className="settings-row">
          <div className="setting-group">
            <label>Seviye</label>
            <select value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="A1">A1 - Başlangıç</option>
              <option value="A2">A2 - Temel</option>
              <option value="B1">B1 - Orta</option>
              <option value="B2">B2 - Orta-İleri</option>
              <option value="C1">C1 - İleri</option>
              <option value="C2">C2 - Uzman</option>
            </select>
          </div>
          <div className="setting-group">
            <label>Odak</label>
            <select value={knownMode} onChange={(e) => setKnownMode(e.target.value)}>
              <option value="mixed">🎲 Karışık</option>
              <option value="known">✅ Bildiğim Konular</option>
              <option value="unknown">❓ Bilmediğim Konular</option>
            </select>
          </div>
          <div className="setting-group">
            <label>Konular (opsiyonel)</label>
            <input type="text" value={topicInput} onChange={(e) => setTopicInput(e.target.value)} placeholder="temps_passe_compose, vocab_marche" />
          </div>
        </div>
        {Array.isArray(meta?.recommendedTopics) && meta.recommendedTopics.length > 0 && (
          <div className="recommended-topics">
            <div className="recommended-label">Önerilen Konular:</div>
            <div className="recommended-chips">
              {meta.recommendedTopics.map((t) => (
                <button
                  key={t}
                  className="chip"
                  onClick={() => {
                    const set = new Set(topicInput.split(',').map(s => s.trim()).filter(Boolean));
                    set.add(t);
                    setTopicInput(Array.from(set).join(', '));
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}
        {scenario && (
          <div className="scenario-toggle">
            <label>
              <input type="checkbox" checked={useScenario} onChange={(e) => setUseScenario(e.target.checked)} />
              Senaryo kullan: {scenario}
            </label>
          </div>
        )}
      </div>

      <div className="exercise-progress">
        <div className="progress-bar">
          <div 
            className="progress-fill" 
            style={{ width: `${((currentExercise + 1) / exercises.length) * 100}%` }}
          ></div>
        </div>
        <span className="progress-text">
          Soru {currentExercise + 1} / {exercises.length}
        </span>
      </div>

      <div className="exercise-card">
        <div className="exercise-question">
          <h3>{exercise.question}</h3>
          {exercise.type && (
            <span className="exercise-type-badge">
              {exercise.type === 'fill_blank' && '📝 Boşluk Doldurma'}
              {exercise.type === 'multiple_choice' && '✅ Çoktan Seçmeli'}
              {exercise.type === 'translation' && '🔄 Çeviri'}
              {exercise.type === 'conjugation' && '🔤 Fiil Çekimi'}
            </span>
          )}
        </div>

        {/* Render based on exercise type */}
        {(exercise.type === 'fill_blank' || exercise.type === 'multiple_choice' || !exercise.type) && exercise.options && (
          <div className="exercise-options">
            {exercise.options.map((option, index) => (
              <button
                key={index}
                className={`option-button ${
                  showResults && option === exercise.correctAnswer ? 'correct' :
                  showResults && option === userAnswers[questionKey] && !isCorrect ? 'incorrect' :
                  userAnswers[questionKey] === option ? 'selected' : ''
                }`}
                onClick={() => !showResults && handleAnswer(questionKey, option)}
                disabled={showResults}
              >
                <span className="option-letter">{String.fromCharCode(65 + index)}</span>
                <span className="option-text">{option}</span>
                {showResults && option === exercise.correctAnswer && (
                  <span className="option-icon">✓</span>
                )}
                {showResults && option === userAnswers[questionKey] && !isCorrect && (
                  <span className="option-icon">✗</span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Text input for translation and conjugation */}
        {(exercise.type === 'translation' || exercise.type === 'conjugation') && (
          <div className="exercise-text-input">
            <input
              type="text"
              className={`text-answer-input ${
                showResults ? (isCorrect ? 'correct' : 'incorrect') : ''
              }`}
              value={userAnswers[questionKey] || ''}
              onChange={(e) => !showResults && handleAnswer(questionKey, e.target.value)}
              placeholder={exercise.type === 'translation' ? 'Çevirinizi yazın...' : 'Fiil çekimini yazın...'}
              disabled={showResults}
            />
            {showResults && (
              <div className="text-answer-feedback">
                <div className="user-answer">
                  <strong>Cevabınız:</strong> {userAnswers[questionKey] || '(Boş)'}
                </div>
                <div className="correct-answer">
                  <strong>Doğru cevap:</strong> {exercise.correctAnswer}
                  {exercise.acceptableAnswers && exercise.acceptableAnswers.length > 0 && (
                    <div className="acceptable-answers">
                      <em>Kabul edilen diğer cevaplar:</em> {exercise.acceptableAnswers.join(', ')}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {showResults && exercise.explanation && (
          <div className={`exercise-explanation ${isCorrect ? 'correct' : 'incorrect'}`}>
            <div className="explanation-header">
              {isCorrect ? '✅ Doğru!' : '❌ Yanlış'}
            </div>
            <div className="explanation-text">
              <strong>Açıklama:</strong> {exercise.explanation}
            </div>
          </div>
        )}

        <div className="exercise-actions">
          {!showResults ? (
            <button
              onClick={handleSubmit}
              disabled={!isAnswered}
              className="primary"
            >
              Cevabı Kontrol Et
            </button>
          ) : (
            <button onClick={handleNext} className="primary">
              {currentExercise < exercises.length - 1 ? 'Sonraki Soru' : 'Sonuçları Gör'}
            </button>
          )}
        </div>
      </div>

      <div className="exercise-stats">
        <div className="stat">
          <span className="stat-label">Doğru:</span>
          <span className="stat-value correct">
            {exercises.slice(0, currentExercise + (showResults ? 1 : 0)).reduce((acc, ex, idx) => {
              const key = String(ex?.id ?? `q-${idx}`);
              return acc + (userAnswers[key] === ex.correctAnswer ? 1 : 0);
            }, 0)}
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">Yanlış:</span>
          <span className="stat-value incorrect">
            {exercises.slice(0, currentExercise + (showResults ? 1 : 0)).reduce((acc, ex, idx) => {
              const key = String(ex?.id ?? `q-${idx}`);
              return acc + (userAnswers[key] !== undefined && userAnswers[key] !== ex.correctAnswer ? 1 : 0);
            }, 0)}
          </span>
        </div>
      </div>
    </div>
  );
}
