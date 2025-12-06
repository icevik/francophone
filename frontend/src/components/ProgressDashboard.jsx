import React, { useState, useEffect } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import '../styles/progress-dashboard.css';

const BACKEND_HTTP_URL = import.meta.env.VITE_BACKEND_HTTP_URL || 'http://localhost:4000';

export default function ProgressDashboard({ token }) {
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      const res = await fetch(`${BACKEND_HTTP_URL}/api/v1/analytics/dashboard`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      setDashboardData(data);
      setLoading(false);
    } catch (error) {
      console.error('Dashboard yüklenemedi:', error);
      setLoading(false);
    }
  };

  const formatDuration = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (hours > 0) return `${hours}s ${mins}dk`;
    return `${mins}dk`;
  };

  const getScoreColor = (score) => {
    if (score >= 80) return '#48bb78';
    if (score >= 60) return '#ed8936';
    return '#f56565';
  };

  if (loading) {
    return <div className="dashboard-container"><div className="loading-spinner"><div className="spinner"></div><p>Yükleniyor...</p></div></div>;
  }

  if (!dashboardData) {
    return <div className="dashboard-container"><div className="empty-state"><h3>Veri bulunamadı</h3></div></div>;
  }

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h1>📊 İlerleme Dashboard</h1>
        <p>Öğrenme yolculuğunuzu takip edin</p>
      </div>

      <div className="overview-grid">
        <div className="overview-card">
          <div className="card-icon">💬</div>
          <div className="card-content">
            <div className="card-value">{dashboardData.overview.totalConversations}</div>
            <div className="card-label">Toplam Konuşma</div>
          </div>
        </div>

        <div className="overview-card">
          <div className="card-icon">⏱️</div>
          <div className="card-content">
            <div className="card-value">{formatDuration(dashboardData.overview.totalDuration)}</div>
            <div className="card-label">Toplam Süre</div>
          </div>
        </div>

        <div className="overview-card">
          <div className="card-icon">📚</div>
          <div className="card-content">
            <div className="card-value">{dashboardData.overview.vocabularySize}</div>
            <div className="card-label">Kelime</div>
          </div>
        </div>

        <div className="overview-card">
          <div className="card-icon">🔥</div>
          <div className="card-content">
            <div className="card-value">{dashboardData.overview.currentStreak}</div>
            <div className="card-label">Seri</div>
          </div>
        </div>
      </div>

      <div className="scores-grid">
        <div className="score-card">
          <h3>🗣️ Telaffuz</h3>
          <div className="score-circle" style={{ background: `conic-gradient(${getScoreColor(dashboardData.scores.pronunciation)} ${dashboardData.scores.pronunciation}%, #e2e8f0 0)` }}>
            <div className="score-inner">
              <span className="score-value">{dashboardData.scores.pronunciation}</span>
              <span className="score-max">/100</span>
            </div>
          </div>
        </div>

        <div className="score-card">
          <h3>📝 Gramer</h3>
          <div className="score-circle" style={{ background: `conic-gradient(${getScoreColor(dashboardData.scores.grammar)} ${dashboardData.scores.grammar}%, #e2e8f0 0)` }}>
            <div className="score-inner">
              <span className="score-value">{dashboardData.scores.grammar}</span>
              <span className="score-max">/100</span>
            </div>
          </div>
        </div>
      </div>

      <div className="chart-section">
        <h2>📊 Günlük Aktivite</h2>
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={dashboardData.dailyActivity}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Bar dataKey="count" fill="#667eea" name="Konuşma" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
