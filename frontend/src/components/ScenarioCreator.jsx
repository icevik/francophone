import React, { useState } from 'react';

export default function ScenarioCreator({ onClose, onScenarioCreated }) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    topic: '',
    level: 'B1',
    category: 'Özel',
    goals: '',
    customVocabulary: []
  });
  const [vocabInput, setVocabInput] = useState('');
  const [preview, setPreview] = useState(null);
  const [loadingMessage, setLoadingMessage] = useState('');

  const categories = [
    'Seyahat', 'Yemek', 'Alışveriş', 'İş', 'Eğitim', 
    'Sağlık', 'Sosyal', 'Acil', 'Eğlence', 'Spor', 'Teknoloji', 'Özel'
  ];

  const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const addVocabulary = () => {
    if (vocabInput.trim()) {
      setFormData(prev => ({
        ...prev,
        customVocabulary: [...prev.customVocabulary, vocabInput.trim()]
      }));
      setVocabInput('');
    }
  };

  const removeVocabulary = (index) => {
    setFormData(prev => ({
      ...prev,
      customVocabulary: prev.customVocabulary.filter((_, i) => i !== index)
    }));
  };

  const generatePreview = async () => {
    if (!formData.topic || !formData.level) {
      alert('Lütfen konu ve seviye seçin');
      return;
    }

    setLoading(true);
    
    // Friendly loading messages
    const messages = [
      '🔍 Senin için konu araştırıyorum...',
      '📚 Seviyene uygun konuşmaları listeliyorum...',
      '✨ AI senaryo detaylarını hazırlıyor...',
      '🎯 En uygun kelimeleri seçiyorum...',
      '💬 Örnek diyaloglar oluşturuluyor...',
      '🎨 Son rötuşlar yapılıyor...'
    ];
    
    let messageIndex = 0;
    setLoadingMessage(messages[0]);
    
    const messageInterval = setInterval(() => {
      messageIndex = (messageIndex + 1) % messages.length;
      setLoadingMessage(messages[messageIndex]);
    }, 2000);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/scenarios/generate`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(formData)
      });

      clearInterval(messageInterval);

      if (res.ok) {
        const data = await res.json();
        setLoadingMessage('✅ Senaryo hazır!');
        setTimeout(() => {
          setPreview(data.scenario);
          setStep(2);
          setLoadingMessage('');
        }, 500);
      } else {
        setLoadingMessage('');
        alert('Senaryo oluşturulamadı');
      }
    } catch (e) {
      clearInterval(messageInterval);
      setLoadingMessage('');
      console.error(e);
      alert('Bir hata oluştu');
    } finally {
      setTimeout(() => setLoading(false), 500);
    }
  };

  const confirmCreate = () => {
    if (preview) {
      onScenarioCreated(preview);
      onClose();
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content modal-large scenario-creator" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>🎯 Yeni Senaryo Oluştur</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="modal-body">
          {loading && (
            <div className="loading-overlay">
              <div className="loading-content">
                <div className="loading-spinner-large">
                  <div className="spinner-ring"></div>
                  <div className="spinner-ring"></div>
                  <div className="spinner-ring"></div>
                </div>
                <div className="loading-message">{loadingMessage}</div>
                <div className="loading-hint">AI senaryonu özelleştiriyor...</div>
              </div>
            </div>
          )}

          {!loading && step === 1 && (
            <div className="creator-form">
              <div className="step-indicator">
                <div className="step active">1. Bilgiler</div>
                <div className="step">2. Önizleme</div>
              </div>

              <div className="form-section">
                <label className="form-label">
                  <span className="label-text">Konu / Durum</span>
                  <span className="label-hint">Hangi konuda pratik yapmak istiyorsunuz?</span>
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Örn: Doktora randevu almak, Havaalanında kayıt işlemleri..."
                  value={formData.topic}
                  onChange={(e) => handleChange('topic', e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="form-section">
                  <label className="form-label">
                    <span className="label-text">Seviye</span>
                  </label>
                  <select
                    className="form-select"
                    value={formData.level}
                    onChange={(e) => handleChange('level', e.target.value)}
                  >
                    {levels.map(level => (
                      <option key={level} value={level}>{level}</option>
                    ))}
                  </select>
                </div>

                <div className="form-section">
                  <label className="form-label">
                    <span className="label-text">Kategori</span>
                  </label>
                  <select
                    className="form-select"
                    value={formData.category}
                    onChange={(e) => handleChange('category', e.target.value)}
                  >
                    {categories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-section">
                <label className="form-label">
                  <span className="label-text">Hedefler (Opsiyonel)</span>
                  <span className="label-hint">Bu senaryodan ne öğrenmek istiyorsunuz?</span>
                </label>
                <textarea
                  className="form-textarea"
                  rows="3"
                  placeholder="Örn: Randevu almayı, semptomları açıklamayı öğrenmek istiyorum"
                  value={formData.goals}
                  onChange={(e) => handleChange('goals', e.target.value)}
                />
              </div>

              <div className="form-section">
                <label className="form-label">
                  <span className="label-text">Özel Kelimeler (Opsiyonel)</span>
                  <span className="label-hint">Senaryoda görmek istediğiniz kelimeler</span>
                </label>
                <div className="vocab-input-group">
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Fransızca kelime ekle"
                    value={vocabInput}
                    onChange={(e) => setVocabInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addVocabulary())}
                  />
                  <button className="btn-add" onClick={addVocabulary}>+ Ekle</button>
                </div>
                {formData.customVocabulary.length > 0 && (
                  <div className="vocab-tags">
                    {formData.customVocabulary.map((word, i) => (
                      <span key={i} className="vocab-tag">
                        {word}
                        <button onClick={() => removeVocabulary(i)}>×</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="form-actions">
                <button className="btn-secondary" onClick={onClose}>İptal</button>
                <button 
                  className="btn-primary" 
                  onClick={generatePreview}
                  disabled={!formData.topic}
                >
                  ✨ Önizleme Oluştur
                </button>
              </div>
            </div>
          )}

          {!loading && step === 2 && preview && (
            <div className="creator-preview">
              <div className="step-indicator">
                <div className="step completed">1. Bilgiler</div>
                <div className="step active">2. Önizleme</div>
              </div>

              <div className="preview-card">
                <div className="preview-header">
                  <div className="preview-icon">{preview.icon}</div>
                  <div>
                    <h3>{preview.title}</h3>
                    <div className="preview-meta">
                      <span className="badge">{preview.level}</span>
                      <span className="badge">{preview.category}</span>
                      <span className="badge">⏱️ {preview.estimatedTime} dk</span>
                      <span className="badge">{'⭐'.repeat(preview.difficulty)}</span>
                    </div>
                  </div>
                </div>

                <div className="preview-section">
                  <h4>📝 Açıklama</h4>
                  <p>{preview.description}</p>
                </div>

                <div className="preview-section">
                  <h4>📚 Kelimeler ({preview.vocabulary.length})</h4>
                  <div className="vocab-grid">
                    {preview.vocabulary.map((word, i) => (
                      <span key={i} className="vocab-chip">{word}</span>
                    ))}
                  </div>
                </div>

                <div className="preview-section">
                  <h4>🎯 Durumlar</h4>
                  <ul className="situations-list">
                    {preview.situations.map((sit, i) => (
                      <li key={i}>{sit}</li>
                    ))}
                  </ul>
                </div>

                {preview.sampleDialogue && (
                  <div className="preview-section">
                    <h4>💬 Örnek Diyalog</h4>
                    <div className="sample-dialogue">
                      {preview.sampleDialogue}
                    </div>
                  </div>
                )}
              </div>

              <div className="form-actions">
                <button className="btn-secondary" onClick={() => setStep(1)}>
                  ← Geri Dön
                </button>
                <button className="btn-primary" onClick={confirmCreate}>
                  ✓ Senaryoyu Kaydet
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
