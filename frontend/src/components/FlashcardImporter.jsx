import React, { useState } from 'react';

export default function FlashcardImporter({ onClose, onImported }) {
  const [csvText, setCsvText] = useState('');
  const [loading, setLoading] = useState(false);

  const handleImport = async () => {
    if (!csvText.trim()) return;
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards/import`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ csvText })
      });
      if (res.ok) {
        onImported?.();
      } else {
        alert('İçe aktarma başarısız');
      }
    } catch (e) {
      console.error('Import error:', e);
      alert('Bir hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content modal-medium" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>⬆️ CSV İçe Aktar</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <p>CSV formatı: <code>wordFrench,wordTurkish,exampleSentence,deck</code></p>
          <textarea
            className="form-textarea"
            rows="10"
            placeholder={`bonjour,merhaba,bonjour comment allez-vous?,günlük\nmerci,teşekkürler,merci beaucoup,günlük`}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />

          <div className="form-actions">
            <button className="btn-secondary" onClick={onClose}>İptal</button>
            <button className="btn-primary" onClick={handleImport} disabled={loading || !csvText.trim()}>
              {loading ? 'İçe aktarılıyor...' : 'İçe Aktar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
