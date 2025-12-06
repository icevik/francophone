import React, { useState, useEffect } from 'react';

export default function Gamification() {
  const [achievements, setAchievements] = useState([]);
  const [userLevel, setUserLevel] = useState(1);
  const [xp, setXp] = useState(0);
  const [nextLevelXp, setNextLevelXp] = useState(100);

  useEffect(() => {
    fetchAchievements();
  }, []);

  const fetchAchievements = async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;

      const response = await fetch(
        `${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/achievements`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      if (response.ok) {
        const data = await response.json();
        setAchievements(data.achievements || []);
        setUserLevel(data.level || 1);
        setXp(data.xp || 0);
        setNextLevelXp(data.nextLevelXp || 100);
      }
    } catch (error) {
      console.error('Failed to fetch achievements:', error);
      setAchievements([]);
    }
  };

  const calculateProgress = () => {
    return Math.min((xp / nextLevelXp) * 100, 100);
  };

  const unlockedAchievements = achievements.filter(a => a.unlocked);
  const lockedAchievements = achievements.filter(a => !a.unlocked);

  return (
    <div className="gamification-container">
      <div className="gamification-header">
        <h2>🏆 Başarılar ve İlerleme</h2>
        <p className="subtitle">Hedeflerine ulaş ve rozetler kazan!</p>
      </div>

      <div className="level-card">
        <div className="level-info">
          <div className="level-badge">
            <span className="level-number">{userLevel}</span>
            <span className="level-label">Seviye</span>
          </div>
          <div className="xp-info">
            <div className="xp-bar">
              <div 
                className="xp-fill" 
                style={{ width: `${calculateProgress()}%` }}
              ></div>
            </div>
            <div className="xp-text">
              {xp} / {nextLevelXp} XP
            </div>
          </div>
        </div>
        <div className="level-perks">
          <h4>Seviye Avantajları:</h4>
          <ul>
            <li>✨ Özel avatar çerçeveleri</li>
            <li>🎯 Gelişmiş analiz raporları</li>
            <li>🎁 Bonus kelime kartları</li>
          </ul>
        </div>
      </div>

      <div className="achievements-section">
        <h3>Kazanılan Rozetler ({unlockedAchievements.length})</h3>
        <div className="achievements-grid">
          {unlockedAchievements.map(achievement => (
            <div key={achievement.id} className="achievement-card unlocked">
              <div className="achievement-icon">{achievement.title.split(' ')[0]}</div>
              <div className="achievement-content">
                <h4>{achievement.title.substring(2)}</h4>
                <p>{achievement.description}</p>
                <div className="achievement-meta">
                  <span className="xp-badge">+{achievement.xpReward} XP</span>
                  {achievement.unlockedAt && (
                    <span className="unlock-date">
                      {new Date(achievement.unlockedAt).toLocaleDateString('tr-TR')}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="achievements-section">
        <h3>Kilitli Rozetler ({lockedAchievements.length})</h3>
        <div className="achievements-grid">
          {lockedAchievements.map(achievement => (
            <div key={achievement.id} className="achievement-card locked">
              <div className="achievement-icon grayscale">{achievement.title.split(' ')[0]}</div>
              <div className="achievement-content">
                <h4>{achievement.title.substring(2)}</h4>
                <p>{achievement.description}</p>
                {achievement.progress !== undefined && (
                  <div className="achievement-progress">
                    <div className="progress-bar">
                      <div 
                        className="progress-fill" 
                        style={{ width: `${(achievement.progress / achievement.total) * 100}%` }}
                      ></div>
                    </div>
                    <span className="progress-text">
                      {achievement.progress} / {achievement.total}
                    </span>
                  </div>
                )}
                <div className="achievement-meta">
                  <span className="xp-badge">+{achievement.xpReward} XP</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="leaderboard-section">
        <h3>🏅 Liderlik Tablosu</h3>
        <div className="leaderboard-info">
          <p>Yakında: Arkadaşlarınla yarış ve en iyiler arasına gir!</p>
        </div>
      </div>
    </div>
  );
}
