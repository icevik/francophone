const { z } = require('zod');

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().optional(),
  level: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const conversationCreateSchema = z.object({
  title: z.string().min(1),
  scenario: z.string().optional(),
});

const messageCreateSchema = z.object({
  conversationId: z.string().min(1),
  sender: z.enum(['USER', 'AI']),
  userTranscript: z.string().optional(),
  aiResponseJson: z.any().optional(),
  userAudioUrl: z.string().optional(),
  aiAudioUrl: z.string().optional(),
});

const flashcardCreateSchema = z.object({
  wordFrench: z.string().min(1),
  wordTurkish: z.string().min(1),
  exampleSentence: z.string().optional(),
  audioUrl: z.string().optional(),
  deck: z.string().optional(),
});

module.exports = {
  signupSchema,
  loginSchema,
  conversationCreateSchema,
  messageCreateSchema,
  flashcardCreateSchema,
};
