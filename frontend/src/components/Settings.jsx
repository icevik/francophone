import React, { useEffect, useState } from 'react';
import '../styles/settings.css';

export default function Settings({ user, token, onUserUpdate }) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    level: 'B1'
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [stats, setStats] = useState(null);
  const [account, setAccount] = useState({ id: '', createdAt: '' });

  const BACKEND_HTTP_URL = import.meta.env.VITE_BACKEND_HTTP_URL || 'http://localhost:4000';

  useEffect(() => {
    fetchUserData();
    fetchUserStats();
  }, []);

  const fetchUserData = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${BACKEND_HTTP_URL}/api/v1/users/me`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        setFormData({
          name: data.user.name || '',
          email: data.user.email || '',
          level: data.user.level || 'B1'
        });
        setAccount({ id: data.user.id, createdAt: data.user.createdAt });
      }
    } catch (error) {
      console.error('Failed to fetch user data:', error);
      setMessage({ type: 'error', text: 'Kullanıcı bilgileri yüklenemedi' });
    } finally {
      setLoading(false);
    }
  };

  const fetchUserStats = async () => {
    try {
      const response = await fetch(`${BACKEND_HTTP_URL}/api/v1/progress/me`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name.trim()) {
      setMessage({ type: 'error', text: 'İsim boş bırakılamaz' });
      return;
    }

    try {
      setSaving(true);
      setMessage({ type: '', text: '' });

      const response = await fetch(`${BACKEND_HTTP_URL}/api/v1/users/me`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: formData.name,
          level: formData.level
        })
      });

      if (response.ok) {
        const data = await response.json();
        setMessage({ type: 'success', text: 'Ayarlar başarıyla kaydedildi!' });
        
        // Update localStorage and notify parent
        const updatedUser = { ...user, ...data.user };
        localStorage.setItem('user', JSON.stringify(updatedUser));
        if (onUserUpdate) {
          onUserUpdate(updatedUser);
        }

        // Refresh stats if level changed
        if (formData.level !== user?.level) {
          setTimeout(() => {
            fetchUserStats();
          }, 500);
        }
      } else {
        const error = await response.json();
        setMessage({ type: 'error', text: error.error || 'Kaydetme başarısız oldu' });
      }
    } catch (error) {
      console.error('Failed to update settings:', error);
      setMessage({ type: 'error', text: 'Bir hata oluştu' });
    } finally {
      setSaving(false);
    }
  };

  const getLevelDescription = (level) => {
    const descriptions = {
      'A1': 'Başlangıç - Temel kelimeler ve basit cümleler',
      'A2': 'Temel - Günlük konuşmalar ve basit metinler',
      'B1': 'Orta - Günlük hayatta rahat iletişim',
      'B2': 'Orta İleri - Karmaşık konularda akıcı iletişim',
      'C1': 'İleri - Neredeyse ana dili gibi kullanım',
      'C2': 'Uzman - Ana dili seviyesinde hakimiyet'
    };
    return descriptions[level] || '';
  };

  if (loading) {
    return (
      <div className="settings-container">
        <div className="loading-state">
          <div className="loading-spinner"></div>
          <p>Yükleniyor...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="settings-container">
      <div className="settings-header">
        <h1 className="settings-title">Ayarlar</h1>
        <p className="settings-subtitle">Profil bilgilerinizi ve tercihlerinizi yönetin</p>
      </div>

      {message.text && (
        <div className={`settings-message ${message.type}`}>
          <span className="message-icon">
            {message.type === 'success' ? '✓' : '⚠'}
          </span>
          <span>{message.text}</span>
        </div>
      )}

      <div className="settings-content">
        {/* Profile Section */}
        <div className="settings-section">
          <div className="section-header">
            <svg className="section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            <h2 className="section-title">Profil Bilgileri</h2>
          </div>

          <form onSubmit={handleSubmit} className="settings-form">
            <div className="form-group">
              <label htmlFor="name" className="form-label">
                İsim
              </label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                className="form-input"
                placeholder="Adınızı girin"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="email" className="form-label">
                E-posta
              </label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                className="form-input"
                disabled
                title="E-posta adresi değiştirilemez"
              />
              <p className="form-hint">E-posta adresi değiştirilemez</p>
            </div>

            <div className="form-group">
              <label htmlFor="level" className="form-label">
                Fransızca Seviyesi (CEFR)
              </label>
              <select
                id="level"
                name="level"
                value={formData.level}
                onChange={handleInputChange}
                className="form-select"
              >
                <option value="A1">A1 - Başlangıç</option>
                <option value="A2">A2 - Temel</option>
                <option value="B1">B1 - Orta</option>
                <option value="B2">B2 - Orta İleri</option>
                <option value="C1">C1 - İleri</option>
                <option value="C2">C2 - Uzman</option>
              </select>
              <p className="form-hint">{getLevelDescription(formData.level)}</p>
            </div>

            <div className="form-actions">
              <button 
                type="submit" 
                className="btn-primary"
                disabled={saving}
              >
                {saving ? (
                  <>
                    <span className="btn-spinner"></span>
                    Kaydediliyor...
                  </>
                ) : (
                  <>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Değişiklikleri Kaydet
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Stats Overview */}
        {stats && (
          <div className="settings-section">
            <div className="section-header">
              <svg className="section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              <h2 className="section-title">İstatistiklerim</h2>
            </div>

            <div className="stats-grid">
              <div className="stat-item">
                <div className="stat-icon stat-icon-words">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                  </svg>
                </div>
                <div className="stat-content">
                  <div className="stat-value">{stats.wordsLearned || 0}</div>
                  <div className="stat-label">Öğrenilen Kelime</div>
                </div>
              </div>

              <div className="stat-item">
                <div className="stat-icon stat-icon-streak">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
                  </svg>
                </div>
                <div className="stat-content">
                  <div className="stat-value">{stats.streak || 0}</div>
                  <div className="stat-label">Günlük Seri</div>
                </div>
              </div>

              <div className="stat-item">
                <div className="stat-icon stat-icon-time">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div className="stat-content">
                  <div className="stat-value">{Math.floor((stats.totalPracticeTime || 0) / 60)}</div>
                  <div className="stat-label">Dakika Pratik</div>
                </div>
              </div>

              <div className="stat-item">
                <div className="stat-icon stat-icon-conversations">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                </div>
                <div className="stat-content">
                  <div className="stat-value">{stats.conversationsCount || 0}</div>
                  <div className="stat-label">Konuşma</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Account Info */}
        <div className="settings-section">
          <div className="section-header">
            <svg className="section-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <h2 className="section-title">Hesap Bilgileri</h2>
          </div>

          <div className="info-grid">
            <div className="info-item">
              <span className="info-label">Hesap ID</span>
              <span className="info-value">{account.id ? `${account.id.substring(0,8)}...` : '—'}</span>
            </div>
            <div className="info-item">
              <span className="info-label">Kayıt Tarihi</span>
              <span className="info-value">
                {account.createdAt ? new Date(account.createdAt).toLocaleDateString('tr-TR') : 'Bilinmiyor'}
              </span>
            </div>
            <div className="info-item">
              <span className="info-label">Mevcut Seviye</span>
              <span className="info-value level-badge">{formData.level}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
