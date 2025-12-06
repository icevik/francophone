import React, { useState } from 'react';

export default function ErrorTooltip({ correction, children }) {
  const [showTooltip, setShowTooltip] = useState(false);

  if (!correction) return children;

  return (
    <span 
      className="error-tooltip-wrapper"
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
      onClick={() => setShowTooltip(!showTooltip)}
    >
      <span className={`error-text ${correction.type}`}>
        {children}
      </span>
      {showTooltip && (
        <div className="error-tooltip">
          <div className="tooltip-header">
            <span className="tooltip-icon">
              {correction.type === 'grammar' && '📖'}
              {correction.type === 'vocabulary' && '📚'}
              {correction.type === 'pronunciation' && '🗣️'}
              {correction.type === 'other' && '💡'}
            </span>
            <span className="tooltip-type">
              {correction.type === 'grammar' && 'Gramer Hatası'}
              {correction.type === 'vocabulary' && 'Kelime Hatası'}
              {correction.type === 'pronunciation' && 'Telaffuz'}
              {correction.type === 'other' && 'Diğer'}
            </span>
          </div>
          <div className="tooltip-content">
            <div className="tooltip-correction">
              <strong>Doğrusu:</strong> {correction.corrected}
            </div>
            {correction.explanation && (
              <div className="tooltip-explanation">
                {correction.explanation}
              </div>
            )}
          </div>
        </div>
      )}
    </span>
  );
}
