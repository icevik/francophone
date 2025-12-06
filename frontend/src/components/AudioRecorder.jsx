import React, { useEffect, useRef, useState } from 'react';
import { socket } from '../api/socket.js';
import Waveform from './Waveform.jsx';

export default function AudioRecorder({ level = 'B1', scenario = null }) {
  const mediaRecorderRef = useRef(null);
  const [recording, setRecording] = useState(false);
  const [stream, setStream] = useState(null);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const startRecording = async () => {
    const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    setStream(audioStream);
    const mr = new MediaRecorder(audioStream, { mimeType: 'audio/webm' });
    mediaRecorderRef.current = mr;

    // Get user ID from localStorage if available
    const token = localStorage.getItem('token');
    let userId = null;
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        userId = payload.id || payload.userId || null;
      } catch (e) {
        console.error('Failed to parse token:', e);
      }
    }

    socket.emit('audio_start', { 
      mimeType: 'audio/webm', 
      level: level,
      userId: userId,
      scenario: scenario || window.selectedScenario?.id || null,
      token: token
    });

    mr.addEventListener('dataavailable', async (event) => {
      if (event.data && event.data.size > 0) {
        const arrayBuffer = await event.data.arrayBuffer();
        socket.emit('audio_chunk', arrayBuffer);
      }
    });

    mr.addEventListener('stop', () => {
      socket.emit('audio_end');
      audioStream.getTracks().forEach((t) => t.stop());
      setStream(null);
    });

    mr.start(250); // 250ms aralıklarla chunk gönder
    setRecording(true);
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  return (
    <div className="recorder-container">
      <Waveform isRecording={recording} stream={stream} />
      <div className="recorder-controls">
        <button 
          onClick={startRecording} 
          disabled={recording}
          className={`record-button ${recording ? 'recording' : ''}`}
        >
          {recording ? '🔴 Kaydediliyor...' : '🎤 Konuşmayı Başlat'}
        </button>
        <button 
          onClick={stopRecording} 
          disabled={!recording} 
          className="stop-button"
        >
          ⏹️ Bitir
        </button>
      </div>
    </div>
  );
}
