import React, { useState, useEffect } from 'react';
import '../styles/wizard.css';

export default function ExerciseWizard({ onStart, onClose }) {
  const [step, setStep] = useState(1);
  const [area, setArea] = useState('grammar'); // grammar, vocabulary, translation, scenario, mixed
  const [knownMode, setKnownMode] = useState('mixed'); // known, unknown, mixed
  const [selectedTypes, setSelectedTypes] = useState(['fill_blank']);
  const [level, setLevel] = useState('A1');
  const [topics, setTopics] = useState('');
  const [count, setCount] = useState(10);
  const [scenario, setScenario] = useState('');

  const exerciseTypes = [
    { id: 'fill_blank', label: 'Boşluk Doldurma', icon: '📝' },
    { id: 'multiple_choice', label: 'Çoktan Seçmeli', icon: '✅' },
    { id: 'translation', label: 'Çeviri', icon: '🔄' },
    { id: 'conjugation', label: 'Fiil Çekimi', icon: '🔤' }
  ];

  useEffect(() => {
    // Fetch user level
    (async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) return;
        const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/exercises/meta`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.level) setLevel(data.level);
        }
      } catch (_) {}
    })();
  }, []);

  const toggleType = (typeId) => {
    setSelectedTypes(prev => {
      const has = prev.includes(typeId);
      if (has) return prev.filter(t => t !== typeId);
      return [...prev, typeId];
    });
  };

  const handleStart = () => {
    if (selectedTypes.length === 0) {
      alert('En az bir egzersiz tipi seçmelisiniz!');
      return;
    }
    onStart({
      area,
      knownMode,
      types: selectedTypes,
      level,
      topics: topics.split(',').map(s => s.trim()).filter(Boolean),
      count,
      scenario: scenario.trim() || null
    });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content wizard-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Alıştırma Sihirbazı</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          <div className="wizard-steps">
            <div className={`wizard-step ${step === 1 ? 'active' : ''}`}>1. Alan</div>
            <div className={`wizard-step ${step === 2 ? 'active' : ''}`}>2. Kapsam</div>
            <div className={`wizard-step ${step === 3 ? 'active' : ''}`}>3. Tipler</div>
            <div className={`wizard-step ${step === 4 ? 'active' : ''}`}>4. Ayarlar</div>
          </div>

          {step === 1 && (
            <div className="wizard-content">
              <h3>Hangi alanda çalışmak istersiniz?</h3>
              <div className="area-selector">
                <button className={area === 'grammar' ? 'active' : ''} onClick={() => setArea('grammar')}>
                  Dilbilgisi
                  {area === 'grammar' && <span className="selected-badge">✓</span>}
                </button>
                <button className={area === 'vocabulary' ? 'active' : ''} onClick={() => setArea('vocabulary')}>
                  Kelime
                  {area === 'vocabulary' && <span className="selected-badge">✓</span>}
                </button>
                <button className={area === 'translation' ? 'active' : ''} onClick={() => setArea('translation')}>
                  Çeviri
                  {area === 'translation' && <span className="selected-badge">✓</span>}
                </button>
                <button className={area === 'scenario' ? 'active' : ''} onClick={() => setArea('scenario')}>
                  Senaryo Temelli
                  {area === 'scenario' && <span className="selected-badge">✓</span>}
                </button>
                <button className={area === 'mixed' ? 'active' : ''} onClick={() => setArea('mixed')}>
                  Karışık
                  {area === 'mixed' && <span className="selected-badge">✓</span>}
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="wizard-content">
              <h3>Hangi konularda çalışmak istersiniz?</h3>
              <div className="known-mode-selector">
                <button className={knownMode === 'known' ? 'active' : ''} onClick={() => setKnownMode('known')}>
                  Bildiğim Konular
                  <small>Pratik ettiğiniz konularda pekiştirme</small>
                  {knownMode === 'known' && <span className="selected-badge">✓</span>}
                </button>
                <button className={knownMode === 'unknown' ? 'active' : ''} onClick={() => setKnownMode('unknown')}>
                  Bilmediğim Konular
                  <small>Zayıf olduğunuz alanlarda gelişim</small>
                  {knownMode === 'unknown' && <span className="selected-badge">✓</span>}
                </button>
                <button className={knownMode === 'mixed' ? 'active' : ''} onClick={() => setKnownMode('mixed')}>
                  Karışık
                  <small>Her ikisinden de sorular</small>
                  {knownMode === 'mixed' && <span className="selected-badge">✓</span>}
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="wizard-content">
              <h3>Hangi egzersiz tiplerini istersiniz?</h3>
              <div className="type-selector">
                {exerciseTypes.map(type => {
                  const active = selectedTypes.includes(type.id);
                  return (
                    <button
                      key={type.id}
                      className={active ? 'active' : ''}
                      onClick={() => toggleType(type.id)}
                      aria-pressed={active}
                    >
                      {type.icon} {type.label}
                      {active && <span className="selected-badge">✓</span>}
                    </button>
                  );
                })}
              </div>
              <p style={{ marginTop: '1rem', fontSize: '0.9rem', color: '#666' }}>
                Birden fazla tip seçebilirsiniz. Sorular seçtiğiniz tipler arasından karışık gelecektir.
              </p>
            </div>
          )}

          {step === 4 && (
            <div className="wizard-content">
              <h3>Son ayarlar</h3>
              <div className="settings-form">
                <div className="form-group">
                  <label>Seviye:</label>
                  <select value={level} onChange={(e) => setLevel(e.target.value)}>
                    <option value="A1">A1 - Başlangıç</option>
                    <option value="A2">A2 - Temel</option>
                    <option value="B1">B1 - Orta</option>
                    <option value="B2">B2 - Orta-İleri</option>
                    <option value="C1">C1 - İleri</option>
                    <option value="C2">C2 - Uzman</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Soru Sayısı:</label>
                  <input type="number" min="5" max="50" value={count} onChange={(e) => setCount(parseInt(e.target.value))} />
                </div>
                <div className="form-group">
                  <label>Konular (virgülle ayırın, opsiyonel):</label>
                  <input 
                    type="text" 
                    value={topics} 
                    onChange={(e) => setTopics(e.target.value)}
                    placeholder="temps_passe_compose, vocab_marche"
                  />
                </div>
                <div className="form-group">
                  <label>Senaryo (opsiyonel):</label>
                  <input 
                    type="text" 
                    value={scenario} 
                    onChange={(e) => setScenario(e.target.value)}
                    placeholder="courses_au_marche"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          {step > 1 && (
            <button className="btn-secondary" onClick={() => setStep(step - 1)}>
              ← Geri
            </button>
          )}
          {step < 4 ? (
            <button className="btn-primary" onClick={() => setStep(step + 1)}>
              İleri →
            </button>
          ) : (
            <button className="btn-primary" onClick={handleStart}>
              🚀 Başla
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
