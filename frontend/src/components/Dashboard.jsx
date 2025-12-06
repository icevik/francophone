import React, { useEffect, useState } from 'react';

export default function Dashboard({ user, onStartConversation }) {
  const [stats, setStats] = useState({
    wordsLearned: 0,
    streak: 0,
    totalPracticeTime: 0,
    conversationsCount: 0,
    level: 'A1'
  });
  const [flashcardsCount, setFlashcardsCount] = useState(0);
  const [recentConversations, setRecentConversations] = useState([]);
  const [savingLevel, setSavingLevel] = useState(false);

  useEffect(() => {
    fetchUserStats();
    fetchFlashcardsCount();
    fetchRecentConversations();
  }, []);

  const fetchUserStats = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        console.log('No token found, skipping stats fetch');
        return;
      }

      const response = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/progress/me`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        setStats({
          wordsLearned: data.wordsLearned || 0,
          streak: data.streak || 0,
          totalPracticeTime: data.totalPracticeTime || 0,
          conversationsCount: data.conversationsCount || 0,
          level: data.user?.level || 'A1'
        });
      }
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
  };

  const handleLevelChange = async (e) => {
    const newLevel = e.target.value;
    try {
      setSavingLevel(true);
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/users/me/level`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ level: newLevel })
      });
      if (res.ok) {
        setStats((prev) => ({ ...prev, level: newLevel }));
      }
    } catch (e) {
      console.error('Failed to update level:', e);
    } finally {
      setSavingLevel(false);
    }
  };

  const fetchFlashcardsCount = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;

      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/flashcards?filter=all`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data)
          ? data
          : Array.isArray(data?.data)
            ? data.data
            : Array.isArray(data?.items)
              ? data.items
              : [];
        setFlashcardsCount(items.length);
      } else {
        setFlashcardsCount(0);
      }
    } catch (e) {
      console.error('Failed to fetch flashcards:', e);
    }
  };

  const fetchRecentConversations = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/conversations`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.data)
            ? data.data
            : Array.isArray(data?.items)
              ? data.items
              : Array.isArray(data?.conversations)
                ? data.conversations
                : [];
        // Sort by createdAt desc and take latest 3
        const recent = list
          .slice()
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
          .slice(0, 3);
        setRecentConversations(recent);
      } else {
        setRecentConversations([]);
      }
    } catch (e) {
      console.error('Failed to fetch conversations:', e);
    }
  };

  const formatTime = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) return `${hours}s ${minutes}dk`;
    return `${minutes} dakika`;
  };

  return (
    <div className="modern-dashboard">
      {/* Hero Section */}
      <div className="dashboard-hero">
        <div className="hero-content">
          <h1 className="hero-title">
            Bonjour, <span className="hero-name">{user?.name || 'Demo User'}</span>
          </h1>
          <p className="hero-subtitle">Bugün Fransızca pratiği yapmaya hazır mısın?</p>
        </div>
        <div className="hero-badge">
          <div className="badge-label">SEVİYE</div>
          <div className="badge-value">{stats.level}</div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="stats-container">
        <div className="stat-card">
          <div className="stat-icon-wrapper stat-icon-fire">
            <svg className="stat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.879 16.121A3 3 0 1012.015 11L11 14H9c0 .768.293 1.536.879 2.121z" />
            </svg>
          </div>
          <div className="stat-content">
            <div className="stat-label">GÜNLÜK SERİ</div>
            <div className="stat-value">{stats.streak}</div>
            <div className="stat-footer">Gün üst üste</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper stat-icon-book">
            <svg className="stat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
          <div className="stat-content">
            <div className="stat-label">KELİME</div>
            <div className="stat-value">{stats.wordsLearned}</div>
            <div className="stat-footer">Öğrenildi</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper stat-icon-clock">
            <svg className="stat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="stat-content">
            <div className="stat-label">PRATİK SÜRESİ</div>
            <div className="stat-value-time">{formatTime(stats.totalPracticeTime)}</div>
            <div className="stat-footer">Toplam</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon-wrapper stat-icon-chat">
            <svg className="stat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <div className="stat-content">
            <div className="stat-label">KONUŞMA</div>
            <div className="stat-value">{stats.conversationsCount}</div>
            <div className="stat-footer">Tamamlandı</div>
          </div>
        </div>
      </div>

      {/* CTA Button */}
      <div className="cta-section">
        <button className="cta-button-modern" onClick={onStartConversation}>
          <svg className="cta-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
          </svg>
          <span className="cta-text">Yeni Konuşma Başlat</span>
          <svg className="cta-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
          </svg>
        </button>
      </div>

      {/* Quick Actions Grid */}
      <div className="quick-actions-section">
        <h2 className="section-title">Hızlı Erişim</h2>
        <div className="quick-actions-modern">
          <div className="action-card">
            <div className="action-icon-wrapper action-icon-file">
              <svg className="action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
            </div>
            <div className="action-content">
              <h3 className="action-title">Kelime Kartları</h3>
              <span className="action-badge">{flashcardsCount}</span>
            </div>
          </div>

          <div className="action-card">
            <div className="action-icon-wrapper action-icon-edit">
              <svg className="action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </div>
            <div className="action-content">
              <h3 className="action-title">Yazma Pratiği</h3>
            </div>
          </div>

          <div className="action-card">
            <div className="action-icon-wrapper action-icon-check">
              <svg className="action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            </div>
            <div className="action-content">
              <h3 className="action-title">Alıştırmalar</h3>
            </div>
          </div>

          <div className="action-card">
            <div className="action-icon-wrapper action-icon-chart">
              <svg className="action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div className="action-content">
              <h3 className="action-title">İlerleme Raporu</h3>
            </div>
          </div>
        </div>
      </div>

      {/* Level selector */}
      <div className="level-section">
        <h2 className="section-title">Seviye</h2>
        <div className="level-control">
          <label htmlFor="level">CEFR Seviyesi:</label>
          <select id="level" value={stats.level} onChange={handleLevelChange} disabled={savingLevel}>
            <option value="A1">A1</option>
            <option value="A2">A2</option>
            <option value="B1">B1</option>
            <option value="B2">B2</option>
            <option value="C1">C1</option>
            <option value="C2">C2</option>
          </select>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="activity-section">
        <h2 className="section-title">Son Aktiviteler</h2>
        <div className="activity-timeline">
          {recentConversations.length === 0 ? (
            <div className="timeline-item">
              <div className="timeline-marker timeline-marker-primary"></div>
              <div className="timeline-content">
                <div className="timeline-header">
                  <h4 className="timeline-title">Henüz aktivite yok</h4>
                </div>
                <p className="timeline-time">İlk konuşmanı başlat</p>
              </div>
            </div>
          ) : (
            recentConversations.map((c) => (
              <div className="timeline-item" key={c.id}>
                <div className="timeline-marker timeline-marker-primary"></div>
                <div className="timeline-content">
                  <div className="timeline-header">
                    <h4 className="timeline-title">{c.title || 'Konuşma'}</h4>
                  </div>
                  <p className="timeline-time">{new Date(c.createdAt).toLocaleString('tr-TR')}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
