import React, { useEffect, useRef, useState } from 'react';

export default function ModernAudioPlayer({ src, autoPlay = false, compact = false, title = '' }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0); // 0 - 1
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [volume, setVolume] = useState(1);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => {
      setCurrent(audio.currentTime || 0);
      if (audio.duration) setProgress((audio.currentTime || 0) / audio.duration);
    };
    const onLoaded = () => {
      setDuration(audio.duration || 0);
      if (autoPlay) {
        audio.play().then(() => setIsPlaying(true)).catch(() => {});
      }
    };
    const onEnd = () => {
      setIsPlaying(false);
      setProgress(0);
      setCurrent(0);
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('ended', onEnd);

    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('ended', onEnd);
    };
  }, [autoPlay]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, [rate]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  const handleSeek = (e) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const pct = parseFloat(e.target.value);
    audio.currentTime = pct * duration;
    setProgress(pct);
  };

  const fmt = (sec) => {
    if (!sec || !isFinite(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const cycleRate = () => {
    const rates = [1, 1.25, 1.5];
    const idx = rates.indexOf(rate);
    const next = rates[(idx + 1) % rates.length];
    setRate(next);
  };

  return (
    <div className={`modern-audio ${compact ? 'compact' : ''}`} role="group" aria-label="Ses Oynatıcı">
      <audio ref={audioRef} src={src} preload="metadata" />
      {!compact ? (
        <div className="ma-header">
          <div className="ma-badge" aria-hidden="true">🎵 Ses Oynatıcı</div>
          {title && <div className="ma-title" title={title}>{title}</div>}
        </div>
      ) : (
        <div className="ma-badge compact" aria-hidden="true">🔊 Ses</div>
      )}
      <div className="ma-row">
        <button className="ma-btn ma-play" onClick={togglePlay} aria-label={isPlaying ? 'Durdur' : 'Oynat'}>
          {isPlaying ? '⏸' : '▶️'}
        </button>
        <input
          className="ma-progress"
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={progress}
          onChange={handleSeek}
          aria-label="İlerleme"
        />
        <div className="ma-time" aria-live="polite">{fmt(current)} / {fmt(duration)}</div>
        <button className="ma-btn ma-rate" onClick={cycleRate} title="Hız">
          {rate}x
        </button>
        <input
          className="ma-volume"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => setVolume(parseFloat(e.target.value))}
          aria-label="Ses"
        />
      </div>
    </div>
  );
}
