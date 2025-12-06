import React, { useEffect, useRef, useState } from 'react';
import { socket } from './api/socket.js';
import AudioRecorder from './components/AudioRecorder.jsx';
import TextInput from './components/TextInput.jsx';
import Dashboard from './components/Dashboard.jsx';
import Flashcards from './components/Flashcards.jsx';
import ConversationHistory from './components/ConversationHistory.jsx';
import WritingPractice from './components/WritingPractice.jsx';
import Exercises from './components/Exercises.jsx';
import Scenarios from './components/Scenarios.jsx';
import Gamification from './components/Gamification.jsx';
import ConversationSummary from './components/ConversationSummary.jsx';
import ConversationInterface from './components/ConversationInterface.jsx';
import LiveConversation from './components/LiveConversation.jsx';
import ConversationHistoryDetailed from './components/ConversationHistoryDetailed.jsx';
import PersonalVocabulary from './components/PersonalVocabulary.jsx';
import ProgressDashboard from './components/ProgressDashboard.jsx';
import Settings from './components/Settings.jsx';
import ToastContainer from './components/Toast.jsx';
import Login from './components/Login.jsx';
import Register from './components/Register.jsx';
import './styles/chat-interface.css';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authView, setAuthView] = useState('login'); // login or register
  const [token, setToken] = useState(null);
  const [currentView, setCurrentView] = useState('dashboard'); // dashboard, conversation, flashcards, history, writing, exercises, scenarios, achievements, liveConversation, conversationHistory, vocabulary, progress, settings
  const [aiResponse, setAiResponse] = useState(null);
  const [connected, setConnected] = useState(false);
  const [progress, setProgress] = useState({ bytes: 0, totalChunks: 0 });
  const [transcript, setTranscript] = useState('');
  const [userAudioUrl, setUserAudioUrl] = useState('');
  const [aiAudioUrl, setAiAudioUrl] = useState('');
  const [level, setLevel] = useState('B1');
  const [selectedScenario, setSelectedScenario] = useState(null);
  const [user, setUser] = useState(null);
  const [showSummary, setShowSummary] = useState(false);
  const [currentConversationId, setCurrentConversationId] = useState(null);
  const BACKEND_HTTP_URL = import.meta.env.VITE_BACKEND_HTTP_URL || 'http://localhost:4000';

  // Sidebar scroll affordance state
  const navRef = useRef(null);
  const [navScrollState, setNavScrollState] = useState({ canScroll: false, atTop: true, atBottom: false });

  // Check for existing auth on mount
  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    
    if (savedToken && savedUser) {
      const parsed = JSON.parse(savedUser);
      setToken(savedToken);
      setUser(parsed);
      setIsAuthenticated(true);
      if (parsed?.level) {
        setLevel(parsed.level);
      }
    }
  }, []);

  // Detect sidebar overflow and scroll position to show fades/buttons
  useEffect(() => {
    const el = navRef.current;
    if (!el) return;

    const update = () => {
      const canScroll = el.scrollHeight > el.clientHeight + 1; // tolerance
      const atTop = el.scrollTop <= 0;
      const atBottom = Math.ceil(el.scrollTop + el.clientHeight) >= el.scrollHeight;
      setNavScrollState({ canScroll, atTop, atBottom });
    };

    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, []);

  // Global fetch interceptor to auto-logout on 401
  useEffect(() => {
    const originalFetch = window.fetch;
    const logoutAndRedirect = () => {
      try {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      } catch {}
      setToken(null);
      setUser(null);
      setIsAuthenticated(false);
      setCurrentView('dashboard');
    };
    window.fetch = async (...args) => {
      try {
        const response = await originalFetch(...args);
        if (response && (response.status === 401 || response.status === 403)) {
          // Token invalid/expired or forbidden -> force logout and show auth screen
          logoutAndRedirect();
        }
        return response;
      } catch (err) {
        throw err;
      }
    };
    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  useEffect(() => {
    function onConnect() { setConnected(true); }
    function onDisconnect() { setConnected(false); }

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('audio_ack', () => {});
    socket.on('audio_progress', (p) => setProgress(p));
    socket.on('transcript', (payload) => setTranscript(payload?.text || ''));
    socket.on('ai_response', (payload) => { 
      setAiResponse(payload); 
      setUserAudioUrl(payload?.userAudioUrl || ''); 
      setAiAudioUrl(payload?.aiAudioUrl || '');
      if (payload?.transcript) {
        setTranscript(payload.transcript);
      }
      // Audio playback is handled in ConversationInterface component
    });

    socket.on('conversation_created', ({ conversationId }) => {
      if (conversationId) setCurrentConversationId(conversationId);
    });

    socket.on('initial_greeting', ({ message }) => {
      if (message) {
        setAiResponse({
          responseText: message,
          explanation: '',
          corrections: [],
          newVocabulary: [],
          confidenceScore: 0.8,
          followUpQuestion: ''
        });
      }
    });

    socket.on('conversation_ended', ({ conversationId }) => {
      if (conversationId) setCurrentConversationId(conversationId);
      setShowSummary(true);
    });

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('audio_ack');
      socket.off('audio_progress');
      socket.off('transcript');
      socket.off('ai_response');
      socket.off('conversation_ended');
    };
  }, []);

  const audioSrc = userAudioUrl ? (userAudioUrl.startsWith('http') ? userAudioUrl : `${BACKEND_HTTP_URL}${userAudioUrl}`) : '';
  const aiAudioSrc = aiAudioUrl ? (aiAudioUrl.startsWith('http') ? aiAudioUrl : `${BACKEND_HTTP_URL}${aiAudioUrl}`) : '';

  const handleSelect = (scenario) => {
    setSelectedScenario(scenario);
    window.selectedScenario = scenario;
  };

  const handleStart = () => {
    if (selectedScenario) {
      setCurrentView('conversation');
    }
  };

  const renderView = () => {
    switch (currentView) {
      case 'dashboard':
        return <Dashboard user={user} onStartConversation={() => setCurrentView('conversation')} />;
      case 'flashcards':
        return <Flashcards />;
      case 'history':
        return <ConversationHistory />;
      case 'writing':
        return <WritingPractice />;
      case 'exercises':
        return <Exercises scenario={selectedScenario?.title || selectedScenario?.id} />;
      case 'scenarios':
        return <Scenarios onSelectScenario={handleSelect} onStartConversation={handleStart} />;
      case 'achievements':
        return <Gamification />;
      case 'liveConversation':
        return <LiveConversation user={user} token={token} />;
      case 'conversationHistory':
        return <ConversationHistoryDetailed token={token} />;
      case 'vocabulary':
        return <PersonalVocabulary token={token} />;
      case 'progress':
        return <ProgressDashboard token={token} />;
      case 'settings':
        return <Settings user={user} token={token} onUserUpdate={handleUserUpdate} />;
      case 'conversation':
        return (
          <ConversationInterface
            level={level}
            selectedScenario={selectedScenario}
            user={user}
            token={token}
          />
        );
      default:
        return <Dashboard user={user} onStartConversation={() => setCurrentView('conversation')} />;
    }
  };

  const handleLogin = (userData, userToken) => {
    setUser(userData);
    setToken(userToken);
    setIsAuthenticated(true);
    setLevel(userData.level || 'B1');
  };

  const handleRegister = (userData, userToken) => {
    setUser(userData);
    setToken(userToken);
    setIsAuthenticated(true);
    setLevel(userData.level || 'A1');
  };

  const handleUserUpdate = (updatedUser) => {
    setUser(updatedUser);
    setLevel(updatedUser.level || 'B1');
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
    setIsAuthenticated(false);
    setCurrentView('dashboard');
  };

  // Show auth pages if not authenticated
  if (!isAuthenticated) {
    return (
      <>
        {authView === 'login' ? (
          <Login 
            onLogin={handleLogin}
            onSwitchToRegister={() => setAuthView('register')}
          />
        ) : (
          <Register 
            onRegister={handleRegister}
            onSwitchToLogin={() => setAuthView('login')}
          />
        )}
      </>
    );
  }

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="logo">
          <img src="/logo.png" alt="Francophone AI" className="logo-image" />
        </div>
        <div
          ref={navRef}
          className={`nav-items ${navScrollState.canScroll ? 'is-scrollable' : ''} ${!navScrollState.atTop ? 'has-shadow-top' : ''} ${!navScrollState.atBottom ? 'has-shadow-bottom' : ''}`}
        >
          <button 
            className={`nav-item ${currentView === 'dashboard' ? 'active' : ''}`}
            onClick={() => setCurrentView('dashboard')}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l9-9 9 9"/>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 21V9h6v12"/>
              </svg>
            </span>
            <span className="nav-label">Ana Sayfa</span>
          </button>
          <button 
            className={`nav-item ${currentView === 'conversation' ? 'active' : ''}`}
            onClick={() => setCurrentView('conversation')}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 14a3 3 0 003-3V7a3 3 0 10-6 0v4a3 3 0 003 3z"/>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11a7 7 0 01-14 0"/>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19v4m-4 0h8"/>
              </svg>
            </span>
            <span className="nav-label">Konuşma</span>
          </button>
          <button 
            className={`nav-item ${currentView === 'liveConversation' ? 'active' : ''}`}
            onClick={() => setCurrentView('liveConversation')}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11a7 7 0 01-14 0m14 0a7 7 0 00-14 0m14 0v4a2 2 0 01-2 2H7a2 2 0 01-2-2v-4m14 0H5"/>
                <circle cx="12" cy="8" r="3" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"/>
              </svg>
            </span>
            <span className="nav-label">Canlı Konuşma</span>
          </button>
          <button 
            className={`nav-item ${currentView === 'scenarios' ? 'active' : ''}`}
            onClick={() => setCurrentView('scenarios')}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 8a3 3 0 006 0V5a3 3 0 00-6 0v3zM3 13s3-2 9-2 9 2 9 2-1 6-9 6-9-6-9-6z"/>
              </svg>
            </span>
            <span className="nav-label">Senaryolar</span>
          </button>
          <button 
            className={`nav-item ${currentView === 'flashcards' ? 'active' : ''}`}
            onClick={() => setCurrentView('flashcards')}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
              </svg>
            </span>
            <span className="nav-label">Kelime Kartları</span>
          </button>
          <button 
            className={`nav-item ${currentView === 'exercises' ? 'active' : ''}`}
            onClick={() => setCurrentView('exercises')}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6l4 2m5-2a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
            </span>
            <span className="nav-label">Alıştırmalar</span>
          </button>
          <button 
            className={`nav-item ${currentView === 'writing' ? 'active' : ''}`}
            onClick={() => setCurrentView('writing')}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
              </svg>
            </span>
            <span className="nav-label">Yazma Pratiği</span>
          </button>
          <button 
            className={`nav-item ${currentView === 'conversationHistory' ? 'active' : ''}`}
            onClick={() => setCurrentView('conversationHistory')}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>
              </svg>
            </span>
            <span className="nav-label">Konuşma Geçmişi</span>
          </button>
          <button 
            className={`nav-item ${currentView === 'vocabulary' ? 'active' : ''}`}
            onClick={() => setCurrentView('vocabulary')}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>
              </svg>
            </span>
            <span className="nav-label">Kelime Listem</span>
          </button>
          <button 
            className={`nav-item ${currentView === 'progress' ? 'active' : ''}`}
            onClick={() => setCurrentView('progress')}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
              </svg>
            </span>
            <span className="nav-label">İlerleme</span>
          </button>
          <button 
            className={`nav-item ${currentView === 'achievements' ? 'active' : ''}`}
            onClick={() => setCurrentView('achievements')}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 21h8M12 17v4m-6-8V5h12v8a6 6 0 11-12 0z"/>
              </svg>
            </span>
            <span className="nav-label">Başarılar</span>
          </button>
          <button 
            className={`nav-item ${currentView === 'settings' ? 'active' : ''}`}
            onClick={() => setCurrentView('settings')}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
              </svg>
            </span>
            <span className="nav-label">Ayarlar</span>
          </button>
          <button 
            className="nav-item"
            onClick={handleLogout}
          >
            <span className="nav-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" width="20" height="20">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12H3m12 0l-4-4m4 4l-4 4m6-10V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2h8a2 2 0 002-2v-1"/>
              </svg>
            </span>
            <span className="nav-label">Çıkış</span>
          </button>
        </div>
        {/* Scroll nudgers */}
        {navScrollState.canScroll && !navScrollState.atTop && (
          <button
            className="nav-scroll-btn nav-scroll-up"
            aria-label="Yukarı kaydır"
            onClick={() => navRef.current?.scrollBy({ top: -120, behavior: 'smooth' })}
          >
            <span aria-hidden="true">⌃</span>
          </button>
        )}
        {navScrollState.canScroll && !navScrollState.atBottom && (
          <button
            className="nav-scroll-btn nav-scroll-down"
            aria-label="Aşağı kaydır"
            onClick={() => navRef.current?.scrollBy({ top: 120, behavior: 'smooth' })}
          >
            <span aria-hidden="true">⌄</span>
          </button>
        )}
        <div className="connection-status">
          <div className={`status-indicator ${connected ? 'connected' : 'disconnected'}`}></div>
          <span>{connected ? 'Bağlı' : 'Bağlı değil'}</span>
        </div>
      </nav>

      <main className="main-content">
        {renderView()}
      </main>

      <ToastContainer />
      {showSummary && (
        <ConversationSummary 
          conversationId={currentConversationId}
          onClose={() => setShowSummary(false)}
        />
      )}
    </div>
  );
}
