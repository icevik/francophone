import React, { useState } from 'react';

export default function TextInput({ onSubmit, disabled = false, level = 'B1' }) {
  const [text, setText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!text.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await onSubmit(text.trim());
      setText('');
    } catch (error) {
      console.error('Failed to submit text:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="text-input-form">
      <div className="text-input-container">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder="Fransızca yazın... (Enter ile gönder)"
          disabled={disabled || isSubmitting}
          rows={3}
          className="text-input-field"
        />
        <button
          type="submit"
          disabled={!text.trim() || disabled || isSubmitting}
          className="text-submit-button"
        >
          {isSubmitting ? '⏳' : '📤'} Gönder
        </button>
      </div>
      <div className="text-input-hint">
        💡 İpucu: Mikrofon yerine yazarak da pratik yapabilirsiniz
      </div>
    </form>
  );
}
