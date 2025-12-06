import React, { useState, useEffect, useCallback } from 'react';
import ScenarioCreator from './ScenarioCreator.jsx';

export default function Scenarios({ onSelectScenario, onStartConversation }) {
  const [selectedScenario, setSelectedScenario] = useState(null);
  const [scenarios, setScenarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isStarting, setIsStarting] = useState(false);
  const [showCreator, setShowCreator] = useState(false);
  const [filter, setFilter] = useState('all'); // all, official, custom, favorites
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const fetchScenarios = useCallback(async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      if (!token) { setLoading(false); return; }
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/scenarios`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : [];
        setScenarios(items);
      }
    } catch (e) {
      console.error('Failed to fetch scenarios:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchScenarios();
  }, [fetchScenarios]);

  const handleSelect = (scenario) => {
    setSelectedScenario(scenario);
  };

  // Keyboard shortcuts: Enter to start selected scenario, Esc to clear selection
  useEffect(() => {
    const onKey = (e) => {
      if (!selectedScenario || isStarting) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        handleStart(selectedScenario);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedScenario(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedScenario, isStarting]);

  const handleStart = async (scenario) => {
    if (!scenario || isStarting) return;
    setIsStarting(true);
    
    // Signal that scenario is being launched (for boot overlay)
    sessionStorage.setItem('scenarioLaunching', 'true');
    sessionStorage.setItem('scenarioLaunchTime', Date.now().toString());
    
    // Start immediately for snappy UX
    onSelectScenario(scenario);
    onStartConversation();
    
    // Fire-and-forget usage update in background
    if (!scenario.isOfficial && scenario.id) {
      try {
        const token = localStorage.getItem('token');
        fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/scenarios/${scenario.id}`, {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ incrementUsage: true })
        }).catch(() => {});
      } catch (e) {
        // no-op
      }
    }
    // Re-enable quickly (view will likely navigate away)
    setTimeout(() => setIsStarting(false), 1000);
  };

  const toggleFavorite = async (scenario, e) => {
    e.stopPropagation();
    if (scenario.isOfficial) return;
    
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/scenarios/${scenario.id}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ isFavorite: !scenario.isFavorite })
      });
      
      if (res.ok) {
        fetchScenarios();
      }
    } catch (e) {
      console.error('Failed to toggle favorite:', e);
    }
  };

  const deleteScenario = async (scenario, e) => {
    e.stopPropagation();
    if (scenario.isOfficial) return;
    
    if (!confirm(`"${scenario.title}" senaryosunu silmek istediğinize emin misiniz?`)) return;
    
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_BACKEND_HTTP_URL}/api/v1/scenarios/${scenario.id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (res.ok) {
        fetchScenarios();
      }
    } catch (e) {
      console.error('Failed to delete scenario:', e);
    }
  };

  const handleScenarioCreated = (newScenario) => {
    setScenarios(prev => [newScenario, ...prev]);
    setShowCreator(false);
  };

  // Filter and search scenarios
  const filteredScenarios = scenarios.filter(scenario => {
    // Filter by type
    if (filter === 'official' && !scenario.isOfficial) return false;
    if (filter === 'custom' && scenario.isOfficial) return false;
    if (filter === 'favorites' && !scenario.isFavorite) return false;
    
    // Filter by category
    if (categoryFilter !== 'all' && scenario.category !== categoryFilter) return false;
    
    // Search
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return scenario.title.toLowerCase().includes(query) ||
             scenario.description.toLowerCase().includes(query);
    }
    
    return true;
  });

  const categories = [...new Set(scenarios.map(s => s.category).filter(Boolean))];
  const customCount = scenarios.filter(s => !s.isOfficial).length;
  const favoriteCount = scenarios.filter(s => s.isFavorite).length;

  return (
    <div className="scenarios-container">
      {showCreator && (
        <ScenarioCreator 
          onClose={() => setShowCreator(false)}
          onScenarioCreated={handleScenarioCreated}
        />
      )}

      <div className="scenarios-header">
        <div className="header-content">
          <h2>🎭 Konuşma Senaryoları</h2>
          <p className="subtitle">Gerçek hayat durumlarında pratik yapın</p>
        </div>
        <button className="btn-create" onClick={() => setShowCreator(true)}>
          <span className="btn-icon">✨</span>
          <span>Yeni Senaryo Oluştur</span>
        </button>
      </div>

      {/* Filters and Search */}
      <div className="scenarios-controls">
        <div className="search-box">
          <span className="search-icon">🔍</span>
          <input
            type="text"
            placeholder="Senaryo ara..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="filter-tabs">
          <button 
            className={`filter-tab ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            Tümü ({scenarios.length})
          </button>
          <button 
            className={`filter-tab ${filter === 'official' ? 'active' : ''}`}
            onClick={() => setFilter('official')}
          >
            Resmi
          </button>
          <button 
            className={`filter-tab ${filter === 'custom' ? 'active' : ''}`}
            onClick={() => setFilter('custom')}
          >
            Benim ({customCount})
          </button>
          <button 
            className={`filter-tab ${filter === 'favorites' ? 'active' : ''}`}
            onClick={() => setFilter('favorites')}
          >
            ⭐ Favoriler ({favoriteCount})
          </button>
        </div>

        {categories.length > 0 && (
          <div className="category-filter">
            <select 
              value={categoryFilter} 
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="category-select"
            >
              <option value="all">Tüm Kategoriler</option>
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="scenarios-grid">
        {filteredScenarios.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📭</div>
            <h3>Senaryo bulunamadı</h3>
            <p>Arama kriterlerinize uygun senaryo yok.</p>
            {filter !== 'all' && (
              <button className="btn-secondary" onClick={() => setFilter('all')}>
                Tüm Senaryoları Göster
              </button>
            )}
          </div>
        ) : (
          filteredScenarios.map(scenario => (
            <div
              key={scenario.id}
              className={`scenario-card ${selectedScenario?.id === scenario.id ? 'selected' : ''} ${!scenario.isOfficial ? 'custom' : ''}`}
              onClick={() => handleSelect(scenario)}
            >
              <div className="scenario-header">
                <div className="scenario-title-row">
                  {scenario.icon && <span className="scenario-icon">{scenario.icon}</span>}
                  <h3>{scenario.title}</h3>
                </div>
                <div className="scenario-badges">
                  <span className="scenario-level">{scenario.level}</span>
                  {!scenario.isOfficial && (
                    <span className="custom-badge">Özel</span>
                  )}
                </div>
              </div>

              <p className="scenario-description">{scenario.description}</p>

              {scenario.estimatedTime && (
                <div className="scenario-meta">
                  <span>⏱️ {scenario.estimatedTime} dk</span>
                  {scenario.difficulty && (
                    <span>{'⭐'.repeat(scenario.difficulty)}</span>
                  )}
                  {scenario.usageCount > 0 && (
                    <span>🎯 {scenario.usageCount}x kullanıldı</span>
                  )}
                </div>
              )}

              <div className="scenario-vocabulary">
                <strong>Kelimeler:</strong>
                <div className="vocabulary-tags">
                  {scenario.vocabulary.slice(0, 4).map((word, i) => (
                    <span key={i} className="vocab-tag">{word}</span>
                  ))}
                  {scenario.vocabulary.length > 4 && (
                    <span className="vocab-tag more">+{scenario.vocabulary.length - 4}</span>
                  )}
                </div>
              </div>

              <div className="scenario-situations">
                <strong>Durumlar:</strong>
                <ul>
                  {scenario.situations.slice(0, 3).map((situation, i) => (
                    <li key={i}>{situation}</li>
                  ))}
                </ul>
              </div>

              {!scenario.isOfficial && (
                <div className="scenario-actions">
                  <button 
                    className={`action-btn favorite ${scenario.isFavorite ? 'active' : ''}`}
                    onClick={(e) => toggleFavorite(scenario, e)}
                    title={scenario.isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                  >
                    {scenario.isFavorite ? '⭐' : '☆'}
                  </button>
                  <button 
                    className="action-btn delete"
                    onClick={(e) => deleteScenario(scenario, e)}
                    title="Sil"
                  >
                    🗑️
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {selectedScenario && (
        <>
          {/* Sticky footer remains for large screens */}
          <div className="scenario-footer">
            <div className="selected-info">
              <span className="selected-label">Seçili:</span>
              <span className="selected-title">{selectedScenario.icon} {selectedScenario.title}</span>
            </div>
            <button onClick={() => handleStart(selectedScenario)} className="btn-start" title="Enter ile başlat (Esc ile iptal)" disabled={isStarting}>
              <span>{isStarting ? '⏳' : '▶️'}</span> {isStarting ? 'Başlatılıyor...' : 'Bu Senaryoyu Başlat'}
            </button>
          </div>

          {/* Floating CTA for visibility */}
          <div className="floating-cta" role="region" aria-live="polite">
            <div className="floating-info">
              <span className="floating-icon">{selectedScenario.icon || '💬'}</span>
              <span className="floating-title">{selectedScenario.title}</span>
            </div>
            <div className="floating-actions">
              <button className="btn-ghost" onClick={() => setSelectedScenario(null)} title="Seçimi temizle (Esc)" disabled={isStarting}>İptal</button>
              <button className="btn-primary" onClick={() => handleStart(selectedScenario)} title="Enter ile başlat" disabled={isStarting}>
                {isStarting ? '⏳ Başlatılıyor...' : '▶️ Başlat'}
              </button>
            </div>
          </div>
        </>
      )}

      <div className="free-conversation">
        <button 
          onClick={() => {
            onSelectScenario(null);
            onStartConversation();
          }}
          className="secondary"
        >
          Serbest Sohbet
        </button>
      </div>
    </div>
  );
}
