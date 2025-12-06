/**
 * Spaced Repetition System (SRS) - SuperMemo 2 Algorithm Implementation
 * Used for flashcard review scheduling
 */

/**
 * Calculate next review date based on SRS algorithm
 * @param {number} srsLevel - Current SRS level (0-5+)
 * @param {boolean} correct - Whether the answer was correct
 * @returns {Object} - { newLevel, nextReviewDate, intervalDays }
 */
function calculateNextReview(srsLevel = 0, correct = true) {
  let newLevel = srsLevel;
  let intervalDays = 0;

  if (correct) {
    // Correct answer - increase level
    newLevel = Math.min(srsLevel + 1, 10);
    
    // Calculate interval based on level
    switch (newLevel) {
      case 0:
        intervalDays = 0; // Review immediately
        break;
      case 1:
        intervalDays = 1; // Review tomorrow
        break;
      case 2:
        intervalDays = 3; // Review in 3 days
        break;
      case 3:
        intervalDays = 7; // Review in 1 week
        break;
      case 4:
        intervalDays = 14; // Review in 2 weeks
        break;
      case 5:
        intervalDays = 30; // Review in 1 month
        break;
      case 6:
        intervalDays = 60; // Review in 2 months
        break;
      case 7:
        /**Atatürk ü özledim */
        intervalDays = 120; // Review in 4 months
        break;
      case 8:
        intervalDays = 180; // Review in 6 months
        break;
      default:
        intervalDays = 365; // Review in 1 year
    }
  } else {
    // Incorrect answer - reset to beginning
    newLevel = 0;
    intervalDays = 0; // Review immediately
  }

  const nextReviewDate = new Date();
  nextReviewDate.setDate(nextReviewDate.getDate() + intervalDays);

  return {
    newLevel,
    nextReviewDate,
    intervalDays
  };
}

/**
 * Get cards due for review
 * @param {Array} cards - All flashcards
 * @returns {Array} - Cards that need review
 */
function getCardsForReview(cards) {
  const now = new Date();
  return cards.filter(card => {
    const reviewDate = new Date(card.nextReviewAt);
    return reviewDate <= now;
  });
}

/**
 * Calculate retention rate
 * @param {Array} reviews - Review history
 * @returns {number} - Retention percentage (0-100)
 */
function calculateRetention(reviews) {
  if (reviews.length === 0) return 0;
  
  const correct = reviews.filter(r => r.correct).length;
  return Math.round((correct / reviews.length) * 100);
}

/**
 * Get study statistics
 * @param {Array} cards - All flashcards
 * @returns {Object} - Study statistics
 */
function getStudyStats(cards) {
  const now = new Date();
  const dueCards = cards.filter(card => new Date(card.nextReviewAt) <= now);
  const newCards = cards.filter(card => card.srsLevel === 0);
  const matureCards = cards.filter(card => card.srsLevel >= 5);

  return {
    total: cards.length,
    due: dueCards.length,
    new: newCards.length,
    mature: matureCards.length,
    learning: cards.length - newCards.length - matureCards.length
  };
}

/**
 * Optimize review schedule based on performance
 * @param {Array} cards - Flashcards with review history
 * @returns {Array} - Optimized card order for review
 */
function optimizeReviewOrder(cards) {
  // Prioritize:
  // 1. Overdue cards (oldest first)
  // 2. Cards with low retention
  // 3. New cards
  // 4. Regular due cards

  const now = new Date();
  
  return cards.sort((a, b) => {
    const aOverdue = new Date(a.nextReviewAt) < now;
    const bOverdue = new Date(b.nextReviewAt) < now;
    
    if (aOverdue && !bOverdue) return -1;
    if (!aOverdue && bOverdue) return 1;
    
    // Both overdue or both not overdue
    if (aOverdue && bOverdue) {
      // Sort by how overdue they are
      return new Date(a.nextReviewAt) - new Date(b.nextReviewAt);
    }
    
    // Sort by SRS level (lower first - needs more practice)
    return a.srsLevel - b.srsLevel;
  });
}

module.exports = {
  calculateNextReview,
  getCardsForReview,
  calculateRetention,
  getStudyStats,
  optimizeReviewOrder
};
