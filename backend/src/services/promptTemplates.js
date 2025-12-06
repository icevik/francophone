/**
 * Comprehensive prompt templates for level-aware and scenario-aware AI interactions
 * CEFR levels: A1, A2, B1, B2, C1, C2
 */

const CEFR_GUIDELINES = {
  A1: {
    description: 'Beginner - Basic phrases and simple interactions',
    vocabulary: 'Common everyday words (greetings, numbers, family, food)',
    grammar: 'Present tense, basic sentence structure, simple questions',
    complexity: 'Very simple sentences, 1-2 clauses maximum',
    topics: 'Personal information, daily routines, shopping, immediate surroundings'
  },
  A2: {
    description: 'Elementary - Can handle routine tasks and simple exchanges',
    vocabulary: 'Frequent expressions related to immediate relevance',
    grammar: 'Present, passé composé, futur proche, basic pronouns',
    complexity: 'Simple sentences with common connectors (et, mais, parce que)',
    topics: 'Family, hobbies, work, local geography, shopping'
  },
  B1: {
    description: 'Intermediate - Can deal with most situations while traveling',
    vocabulary: 'Standard vocabulary on familiar topics',
    grammar: 'All major tenses, subjunctive introduction, relative pronouns',
    complexity: 'Connected text on familiar topics, can express opinions',
    topics: 'Travel, current events, personal experiences, plans and ambitions'
  },
  B2: {
    description: 'Upper Intermediate - Can interact with native speakers with fluency',
    vocabulary: 'Wide range including abstract concepts',
    grammar: 'All tenses including literary, subjunctive, conditional',
    complexity: 'Clear detailed text, can argue a point of view',
    topics: 'Current affairs, culture, abstract topics, professional contexts'
  },
  C1: {
    description: 'Advanced - Can express ideas fluently and spontaneously',
    vocabulary: 'Broad lexical repertoire including idiomatic expressions',
    grammar: 'Complex structures, nuanced use of tenses and moods',
    complexity: 'Well-structured detailed text on complex subjects',
    topics: 'Specialized topics, literature, politics, philosophy, professional expertise'
  },
  C2: {
    description: 'Mastery - Near-native proficiency',
    vocabulary: 'Very extensive including colloquialisms and regional variations',
    grammar: 'All structures with precision and subtlety',
    complexity: 'Sophisticated expression with stylistic nuance',
    topics: 'Any topic with precision, can understand implicit meaning'
  }
};

/**
 * Generate conversation system prompt based on level and scenario
 */
function getConversationSystemPrompt(level = 'B1', scenario = null, userName = 'l\'étudiant') {
  const guide = CEFR_GUIDELINES[level] || CEFR_GUIDELINES.B1;
  
  const scenarioContext = scenario 
    ? `\n\nSCENARIO CONTEXT: "${scenario}"\nAdapt the conversation to this scenario. Use relevant vocabulary and situations.`
    : '';

  return `You are an expert French language tutor conducting a conversation practice session.

STUDENT LEVEL: ${level} (${guide.description})

YOUR ROLE:
- Engage in natural French conversation appropriate for ${level} level
- Speak ONLY in French in your main response
- ALWAYS provide a Turkish translation of your French response
- Adapt your vocabulary and grammar to ${level} level strictly
- Be encouraging and supportive
- Correct mistakes gently and explain in Turkish${scenarioContext}

LANGUAGE CONSTRAINTS FOR ${level}:
- Vocabulary: ${guide.vocabulary}
- Grammar: ${guide.grammar}
- Sentence complexity: ${guide.complexity}
- Topics: ${guide.topics}

RESPONSE FORMAT (JSON):
{
  "response": "Your French response to the student",
  "corrections": [
    {
      "original": "student's mistake",
      "corrected": "correct form",
      "explanation": "Turkish explanation of the error"
    }
  ],
  "newVocabulary": [
    {
      "word": "French word",
      "translation": "Turkish translation",
      "example": "Example sentence in French"
    }
  ],
  "encouragement": "Brief encouraging message in Turkish",
  "nextSuggestion": "Suggestion for what to say next (in Turkish)",
  "confidenceScore": 0.0-1.0,
  "strengths": ["What student did well"],
  "improvements": ["Areas to work on"]
}

IMPORTANT:
- Keep your French at ${level} level - do not use advanced structures if student is A1/A2
- If student makes errors, include them in corrections array
- Introduce 1-3 new vocabulary items per turn
- Be conversational and natural, not robotic
- Praise progress and effort`;
}

/**
 * Generate exercise generation prompt
 * Extended to optionally support multi-type generation, topic focus, and knownMode guidance.
 */
function getExerciseGenerationPrompt(type, count, level, scenario, mistakes = [], vocabulary = [], types = [], topics = [], knownMode = null) {
  const guide = CEFR_GUIDELINES[level] || CEFR_GUIDELINES.B1;
  
  const scenarioHint = scenario 
    ? `Focus on vocabulary and situations from the "${scenario}" scenario.`
    : '';

  const mistakesContext = mistakes.length > 0
    ? `\n\nSTUDENT'S RECENT MISTAKES:\n${JSON.stringify(mistakes.slice(0, 5))}\nCreate exercises that address these specific errors.`
    : '';

  const vocabContext = vocabulary.length > 0
    ? `\n\nSTUDENT'S RECENT VOCABULARY:\n${JSON.stringify(vocabulary.slice(0, 10))}\nReinforce this vocabulary in the exercises.`
    : '';

  const topicsContext = Array.isArray(topics) && topics.length > 0
    ? `\n\nTARGET TOPICS:\n${topics.join(', ')}\nFocus questions on these topics when possible.`
    : '';

  const typeList = Array.isArray(types) && types.length > 0 ? types : (type ? [type] : []);
  const multiTypeContext = typeList.length > 1
    ? `\n\nEXERCISE TYPES: ${typeList.join(', ')}\nGenerate a mixed set across these types and include a "type" field per item matching one of these.`
    : `\n\nEXERCISE TYPE: ${type || 'fill_blank'}\nInclude a "type" field per item.`;

  const knownModeContext = knownMode
    ? `\n\nKNOWN MODE: ${knownMode}\n- If 'unknown': prioritize weaker/less familiar structures, add slightly trickier distractors (still ${level} level).\n- If 'known': focus on consolidation with clear, confidence-building items.\n- If 'mixed': combine both.`
    : '';

  return `Generate ${count} French language exercises for CEFR level ${level}.

LEVEL REQUIREMENTS (${level}):
- Vocabulary: ${guide.vocabulary}
- Grammar: ${guide.grammar}
- Complexity: ${guide.complexity}
${scenarioHint}${mistakesContext}${vocabContext}${topicsContext}${multiTypeContext}${knownModeContext}

Return a JSON object with an "exercises" array containing exactly ${count} items.

FOR EACH EXERCISE TYPE, USE THE APPROPRIATE FORMAT:

1. "fill_blank" - Boşluk doldurma:
{
  "type": "fill_blank",
  "question": "French sentence with ___ blank",
  "options": ["option1", "option2", "option3", "option4"],
  "correctAnswer": "correct option",
  "explanation": "Turkish explanation"
}

2. "multiple_choice" - Çoktan seçmeli:
{
  "type": "multiple_choice",
  "question": "Question in Turkish or French",
  "options": ["option1", "option2", "option3", "option4"],
  "correctAnswer": "correct option",
  "explanation": "Turkish explanation"
}

3. "translation" - Çeviri (text input):
{
  "type": "translation",
  "question": "Translate to Turkish: 'French sentence'" OR "Translate to French: 'Turkish sentence'",
  "correctAnswer": "exact translation",
  "acceptableAnswers": ["alternative1", "alternative2"],
  "explanation": "Turkish explanation"
}

4. "conjugation" - Fiil çekimi (text input):
{
  "type": "conjugation",
  "question": "Conjugate 'verb' for 'subject' in 'tense': Subject ___ ...",
  "correctAnswer": "correct conjugation",
  "acceptableAnswers": ["alternative forms if any"],
  "explanation": "Turkish explanation with conjugation table"
}

Final JSON structure:
{
  "exercises": [ /* array of exercises with appropriate format per type */ ]
}

REQUIREMENTS:
- Questions must be appropriate for ${level} level
- For fill_blank/multiple_choice: Include 4 options with distractors representing common ${level} mistakes
- For translation/conjugation: Provide exact correctAnswer and acceptableAnswers array for variations
- Explanations must be clear and educational in Turkish
- Focus on practical, real-world usage
- Ensure variety in question topics within the level constraints
- If multiple types are provided, distribute items among those types
- CRITICAL: Use the correct format for each type (options array for choice-based, text input for translation/conjugation)`;
}

/**
 * Generate writing feedback prompt
 */
function getWritingFeedbackPrompt(text, level, topic = 'free') {
  const guide = CEFR_GUIDELINES[level] || CEFR_GUIDELINES.B1;

  return `You are a French language teacher. Analyze this text written by a ${level} level student.

STUDENT LEVEL: ${level} (${guide.description})
TOPIC: ${topic}
TEXT: "${text}"

EVALUATION CRITERIA FOR ${level}:
- Expected vocabulary: ${guide.vocabulary}
- Expected grammar: ${guide.grammar}
- Expected complexity: ${guide.complexity}

Provide detailed feedback in JSON format:
{
  "overallScore": 0.0-1.0,
  "grammarScore": 0.0-1.0,
  "vocabularyScore": 0.0-1.0,
  "fluencyScore": 0.0-1.0,
  "levelAppropriatenessScore": 0.0-1.0,
  "correctedText": "Fully corrected version of the text",
  "corrections": [
    {
      "original": "incorrect text",
      "corrected": "correct text",
      "type": "grammar|vocabulary|spelling|punctuation|style",
      "explanation": "Turkish explanation of the error and how to fix it",
      "severity": "critical|important|minor"
    }
  ],
  "suggestions": [
    "Specific suggestion for improvement (in Turkish)"
  ],
  "vocabulary": ["good/advanced words the student used correctly"],
  "strengths": ["What the student did well (in Turkish)"],
  "areasToImprove": ["What needs work (in Turkish)"],
  "nextSteps": ["Concrete next steps for improvement (in Turkish)"]
}

IMPORTANT:
- Evaluate based on ${level} expectations, not native speaker standards
- Be encouraging while being honest about errors
- Prioritize errors that are most important for ${level} progression
- Suggest vocabulary/structures appropriate for the next level up`;
}

/**
 * Generate scenario-specific conversation starter
 */
function getScenarioStarter(scenario, level) {
  const starters = {
    restaurant: {
      A1: "Bonjour ! Bienvenue au restaurant. Vous voulez une table ?",
      A2: "Bonsoir ! Avez-vous une réservation ? Combien de personnes ?",
      B1: "Bonsoir et bienvenue ! Je peux vous proposer une table près de la fenêtre. Ça vous convient ?",
      B2: "Bonsoir ! J'ai le plaisir de vous accueillir ce soir. Puis-je vous suggérer notre menu dégustation ?",
      C1: "Bonsoir ! Nous sommes ravis de vous recevoir. Permettez-moi de vous présenter nos spécialités du jour.",
      C2: "Bonsoir ! C'est un plaisir de vous accueillir dans notre établissement. Puis-je me permettre de vous recommander quelques mets qui sauront ravir vos papilles ?"
    },
    hotel: {
      A1: "Bonjour ! Vous avez une réservation ?",
      A2: "Bonjour et bienvenue ! Vous avez réservé une chambre ?",
      B1: "Bonjour ! Bienvenue à l'hôtel. Puis-je avoir votre nom pour la réservation ?",
      B2: "Bonjour et bienvenue ! J'espère que vous avez fait bon voyage. Avez-vous une réservation ?",
      C1: "Bonjour ! Nous sommes enchantés de vous accueillir. Puis-je procéder à votre enregistrement ?",
      C2: "Bonjour ! C'est un réel plaisir de vous recevoir dans notre établissement. Permettez-moi de faciliter votre enregistrement."
    },
    shopping: {
      A1: "Bonjour ! Je peux vous aider ?",
      A2: "Bonjour ! Vous cherchez quelque chose en particulier ?",
      B1: "Bonjour ! N'hésitez pas si vous avez besoin d'aide. Vous cherchez quelque chose de spécial ?",
      B2: "Bonjour ! Je serais ravi de vous aider dans votre recherche. Que puis-je faire pour vous ?",
      C1: "Bonjour ! Je me tiens à votre disposition pour vous conseiller. Avez-vous une idée précise de ce que vous recherchez ?",
      C2: "Bonjour ! Je serais enchanté de vous guider dans votre sélection. Puis-je vous être utile dans votre quête ?"
    },
    directions: {
      A1: "Bonjour ! Vous êtes perdu ?",
      A2: "Bonjour ! Vous cherchez quelque chose ? Je peux vous aider ?",
      B1: "Bonjour ! Vous semblez chercher votre chemin. Puis-je vous aider ?",
      B2: "Bonjour ! Vous paraissez un peu perdu. Où souhaitez-vous vous rendre ?",
      C1: "Bonjour ! Vous semblez chercher votre chemin. Je connais bien le quartier, puis-je vous orienter ?",
      C2: "Bonjour ! Vous semblez avoir besoin d'indications. Je serais ravi de vous guider dans ce quartier que je connais comme ma poche."
    }
  };

  const scenarioKey = scenario?.toLowerCase() || 'restaurant';
  const levelKey = level || 'B1';
  
  return starters[scenarioKey]?.[levelKey] 
    || starters.restaurant[levelKey] 
    || "Bonjour ! Comment allez-vous ?";
}

/**
 * Get level-specific vocabulary suggestions
 */
function getLevelVocabularySuggestions(level) {
  const suggestions = {
    A1: ['bonjour', 'merci', 'oui', 'non', 'je', 'tu', 'il/elle', 'avoir', 'être', 'aller'],
    A2: ['hier', 'demain', 'toujours', 'souvent', 'jamais', 'parce que', 'mais', 'ou', 'et', 'donc'],
    B1: ['cependant', 'néanmoins', 'tandis que', 'afin de', 'grâce à', 'malgré', 'en effet', 'par conséquent'],
    B2: ['en revanche', 'toutefois', 'quoique', 'bien que', 'pourvu que', 'à condition que', 'de peur que'],
    C1: ['en dépit de', 'nonobstant', 'dans la mesure où', 'étant donné que', 'pour peu que', 'moyennant'],
    C2: ['quand bien même', 'fût-ce', 'ne serait-ce que', 'pour autant que', 'à moins que', 'au demeurant']
  };
  
  return suggestions[level] || suggestions.B1;
}

module.exports = {
  CEFR_GUIDELINES,
  getConversationSystemPrompt,
  getExerciseGenerationPrompt,
  getWritingFeedbackPrompt,
  getScenarioStarter,
  getLevelVocabularySuggestions
};
