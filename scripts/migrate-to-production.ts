import { db } from '../server/db';
import { neon } from '@neondatabase/serverless';
import * as schema from '../shared/schema';

async function migrateToProduction() {
  throw new Error("Cópia automática para produção desativada. Exige revisão e autorização específica; use o fluxo de publicação aprovado.");
  console.log('🚀 Iniciando migração de dados para produção...\n');

  try {
    // Verificar se temos a URL do banco de produção
    const productionDbUrl = process.env.PROD_DATABASE_URL;
    
    if (!productionDbUrl) {
      console.error('❌ Erro: A variável PROD_DATABASE_URL não está definida.');
      console.log('\n📝 Como configurar:');
      console.log('1. Acesse o painel de Deploy/Production no Replit');
      console.log('2. Copie a URL do banco de dados de produção');
      console.log('3. No terminal, execute:');
      console.log('   export PROD_DATABASE_URL="sua-url-de-producao-aqui"');
      console.log('4. Execute novamente: npm run migrate-prod\n');
      process.exit(1);
    }

    // Conectar ao banco de produção
    const prodSql = neon(productionDbUrl);
    const { drizzle } = await import('drizzle-orm/neon-http');
    const prodDb = drizzle(prodSql, { schema });

    console.log('✅ Conectado aos bancos de dados!\n');

    // 1. Migrar Legislaturas
    console.log('📋 Migrando legislaturas...');
    const legislatures = await db.query.legislatures.findMany();
    if (legislatures.length > 0) {
      await prodDb.insert(schema.legislatures).values(legislatures).onConflictDoNothing();
      console.log(`   ✓ ${legislatures.length} legislaturas migradas`);
    }

    // 2. Migrar Usuários
    console.log('👥 Migrando usuários...');
    const users = await db.query.users.findMany();
    if (users.length > 0) {
      await prodDb.insert(schema.users).values(users).onConflictDoNothing();
      console.log(`   ✓ ${users.length} usuários migrados`);
    }

    // 3. Migrar Eventos
    console.log('📅 Migrando eventos...');
    const events = await db.query.events.findMany();
    if (events.length > 0) {
      await prodDb.insert(schema.events).values(events).onConflictDoNothing();
      console.log(`   ✓ ${events.length} eventos migrados`);
    }

    // 4. Migrar Atividades Legislativas
    console.log('📜 Migrando atividades legislativas...');
    const activities = await db.query.legislativeActivities.findMany();
    if (activities.length > 0) {
      await prodDb.insert(schema.legislativeActivities).values(activities).onConflictDoNothing();
      console.log(`   ✓ ${activities.length} atividades migradas`);
    }

    // 5. Migrar Documentos
    console.log('📄 Migrando documentos...');
    const documents = await db.query.documents.findMany();
    if (documents.length > 0) {
      await prodDb.insert(schema.documents).values(documents).onConflictDoNothing();
      console.log(`   ✓ ${documents.length} documentos migrados`);
    }

    // 6. Migrar Comissões
    console.log('🏛️ Migrando comissões...');
    const committees = await db.query.committees.findMany();
    if (committees.length > 0) {
      await prodDb.insert(schema.committees).values(committees).onConflictDoNothing();
      console.log(`   ✓ ${committees.length} comissões migradas`);
    }

    // 7. Migrar Membros de Comissões
    console.log('👔 Migrando membros de comissões...');
    const committeeMembers = await db.select().from(schema.committeeMembers);
    if (committeeMembers.length > 0) {
      await prodDb.insert(schema.committeeMembers).values(committeeMembers).onConflictDoNothing();
      console.log(`   ✓ ${committeeMembers.length} membros de comissões migrados`);
    }

    // 8. Migrar Mesa Diretora
    console.log('🏢 Migrando mesa diretora...');
    const boards = await db.query.boards.findMany();
    if (boards.length > 0) {
      await prodDb.insert(schema.boards).values(boards).onConflictDoNothing();
      console.log(`   ✓ ${boards.length} mesas diretoras migradas`);
    }

    // 9. Migrar Membros da Mesa Diretora
    console.log('👨‍💼 Migrando membros da mesa diretora...');
    const boardMembers = await db.select().from(schema.boardMembers);
    if (boardMembers.length > 0) {
      await prodDb.insert(schema.boardMembers).values(boardMembers).onConflictDoNothing();
      console.log(`   ✓ ${boardMembers.length} membros da mesa diretora migrados`);
    }

    // 10. Migrar Notícias
    console.log('📰 Migrando notícias...');
    const newsCategories = await db.query.newsCategories.findMany();
    if (newsCategories.length > 0) {
      await prodDb.insert(schema.newsCategories).values(newsCategories).onConflictDoNothing();
      console.log(`   ✓ ${newsCategories.length} categorias de notícias migradas`);
    }

    const newsArticles = await db.query.newsArticles.findMany();
    if (newsArticles.length > 0) {
      await prodDb.insert(schema.newsArticles).values(newsArticles).onConflictDoNothing();
      console.log(`   ✓ ${newsArticles.length} notícias migradas`);
    }

    // 11. Migrar Votações
    console.log('🗳️ Migrando votações...');
    const activityVotes = await db.select().from(schema.activityVotes);
    if (activityVotes.length > 0) {
      await prodDb.insert(schema.activityVotes).values(activityVotes).onConflictDoNothing();
      console.log(`   ✓ ${activityVotes.length} votos migrados`);
    }

    // 12. Migrar Presenças
    console.log('✋ Migrando presenças...');
    const attendance = await db.select().from(schema.eventAttendance);
    if (attendance.length > 0) {
      await prodDb.insert(schema.eventAttendance).values(attendance).onConflictDoNothing();
      console.log(`   ✓ ${attendance.length} presenças migradas`);
    }

    // 13. Migrar Comentários
    console.log('💬 Migrando comentários...');
    const eventComments = await db.select().from(schema.eventComments);
    if (eventComments.length > 0) {
      await prodDb.insert(schema.eventComments).values(eventComments).onConflictDoNothing();
      console.log(`   ✓ ${eventComments.length} comentários migrados`);
    }

    // 14. Migrar Timeline
    console.log('⏱️ Migrando timeline...');
    const timeline = await db.select().from(schema.activityTimeline);
    if (timeline.length > 0) {
      await prodDb.insert(schema.activityTimeline).values(timeline).onConflictDoNothing();
      console.log(`   ✓ ${timeline.length} entradas de timeline migradas`);
    }

    console.log('\n✅ Migração concluída com sucesso!');
    console.log('\n📌 Próximos passos:');
    console.log('1. Verifique os dados no banco de produção');
    console.log('2. Os arquivos do Object Storage precisam ser copiados manualmente');
    console.log('3. Configure as variáveis de ambiente no ambiente de produção\n');

  } catch (error) {
    console.error('\n❌ Erro durante a migração:', error);
    process.exit(1);
  }
}

migrateToProduction();
