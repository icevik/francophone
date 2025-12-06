const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const defaultDecks = require('./defaultDecks');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create demo user
  const hashedPassword = await bcrypt.hash('demo123', 10);
  
  const user = await prisma.user.upsert({
    where: { email: 'demo@francophone.ai' },
    update: {},
    create: {
      email: 'demo@francophone.ai',
      name: 'Demo User', //password: demo123
      passwordHash: hashedPassword,
      level: 'B1',
    },
  });

  console.log('✅ Created demo user:', user.email);

  // Create demo conversation
  const conversation = await prisma.conversation.upsert({
    where: { id: 'demo-conversation-1' },
    update: {},
    create: {
      id: 'demo-conversation-1',
      userId: user.id,
      title: 'Ma première conversation',
      scenario: 'Serbest Sohbet',
    },
  });

  console.log('✅ Created demo conversation:', conversation.title);

  // Create demo flashcards from 5 default decks
  const flashcards = [];
  for (const [deckName, cards] of Object.entries(defaultDecks)) {
    cards.forEach(card => {
      flashcards.push({ ...card, deck: deckName });
    });
  }

  for (const card of flashcards) {
    await prisma.flashcard.create({
      data: {
        userId: user.id,
        ...card,
        nextReviewAt: new Date(),
      },
    });
  }

  console.log(`✅ Created ${flashcards.length} demo flashcards`);

  // Create user progress
  await prisma.userProgress.upsert({
    where: { userId: user.id },
    update: {},
    create: {
      userId: user.id,
      wordsLearned: flashcards.length,
      streak: 3,
      totalPracticeTime: 1800, // 30 minutes in seconds
    },
  });

  console.log('✅ Created user progress');

  console.log('🎉 Seeding completed!');
  console.log('\n📝 Demo credentials:');
  console.log('   Email: demo@francophone.ai');
  console.log('   Password: demo123');
}

main()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
