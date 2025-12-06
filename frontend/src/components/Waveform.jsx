import React, { useEffect, useRef } from 'react';

export default function Waveform({ isRecording, stream }) {
  const canvasRef = useRef(null);
  const animationRef = useRef(null);
  const analyserRef = useRef(null);
  const audioContextRef = useRef(null);
  const sourceRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    if (isRecording && stream) {
      setupAudioAnalyser();
    } else {
      cleanup();
    }

    return cleanup;
  }, [isRecording, stream]);

  const setupAudioAnalyser = () => {
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const analyser = audioContext.createAnalyser();
      const source = audioContext.createMediaStreamSource(stream);

      // Higher resolution and smoother response for a modern look
      analyser.fftSize = 1024;
      analyser.minDecibels = -85;
      analyser.maxDecibels = -10;
      analyser.smoothingTimeConstant = 0.85;
      source.connect(analyser);
      
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;
      sourceRef.current = source;
      
      resizeCanvas();
      drawWaveform();
    } catch (error) {
      console.error('Failed to setup audio analyser:', error);
    }
  };

  const drawWaveform = () => {
    const canvas = canvasRef.current;
    if (!canvas || !analyserRef.current) return;

    const ctx = canvas.getContext('2d');
    const analyser = analyserRef.current;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      animationRef.current = requestAnimationFrame(draw);

      analyser.getByteFrequencyData(dataArray);

      // Clear with transparent background
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Minimal spectrum bars
      const barCount = 64;
      const gap = 3;
      const barWidth = (canvas.width / barCount) - gap;
      const centerY = canvas.height / 2;
      const maxBarHeight = canvas.height * 0.4;

      for (let i = 0; i < barCount; i++) {
        const idx = Math.floor((i / barCount) * bufferLength);
        const magnitude = dataArray[idx] / 255;
        const height = Math.max(3, magnitude * maxBarHeight);

        // Calculate color based on frequency (low=blue, mid=purple, high=cyan)
        let color;
        if (i < barCount * 0.33) {
          color = '#667eea'; // Low frequencies - purple
        } else if (i < barCount * 0.66) {
          color = '#8b5cf6'; // Mid frequencies - violet
        } else {
          color = '#a78bfa'; // High frequencies - light purple
        }

        const x = i * (barWidth + gap);
        const y = centerY - height / 2;

        // Draw simple rounded rectangle
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, height, barWidth / 2);
        ctx.fill();
      }
    };

    draw();
  };


  // Resize canvas to match container width and account for device pixel ratio
  const resizeCanvas = () => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    const rect = container.getBoundingClientRect();
    const logicalWidth = Math.floor(rect.width);
    const logicalHeight = Math.floor(rect.height);
    // The canvas element has height controlled via CSS; set internal buffer accordingly
    canvas.width = Math.max(300, logicalWidth) * dpr;
    canvas.height = Math.max(80, logicalHeight) * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  // Attach resize listener
  useEffect(() => {
    const onResize = () => resizeCanvas();
    window.addEventListener('resize', onResize);
    // Initialize size on mount
    setTimeout(onResize, 0);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const cleanup = () => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }
    if (audioContextRef.current) {
      try {
        if (audioContextRef.current.state !== 'closed') {
          audioContextRef.current.close().catch(() => {});
        }
      } catch (_) {}
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    sourceRef.current = null;
  };

  return (
    <div className={`waveform-container ${isRecording ? 'recording' : ''}`} ref={containerRef}>
      <canvas 
        ref={canvasRef} 
        width={600} 
        height={100}
        className="waveform-canvas"
      />
      {!isRecording && (
        <div className="waveform-placeholder">
          <span>🎤 Konuşmaya başlayın...</span>
        </div>
      )}
    </div>
  );
}

