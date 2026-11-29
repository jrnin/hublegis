import { db } from '../server/db';
import * as schema from '../shared/schema';
import { writeFileSync } from 'fs';

async function exportDatabase() {
  console.log('📦 Exportando dados do banco de desenvolvimento...\n');

  const exportData: any = {
    legislatures: [],
    users: [],
    events: [],
    legislativeActivities: [],
    documents: [],
    committees: [],
    committeeMembers: [],
    boards: [],
    boardMembers: [],
    newsCategories: [],
    newsArticles: [],
    activityVotes: [],
    eventAttendance: [],
    eventComments: [],
    activityTimeline: []
  };

  try {
    // Exportar cada tabela
    exportData.legislatures = await db.query.legislatures.findMany();
    console.log(`✓ ${exportData.legislatures.length} legislaturas`);

    exportData.users = await db.query.users.findMany();
    console.log(`✓ ${exportData.users.length} usuários`);

    exportData.events = await db.query.events.findMany();
    console.log(`✓ ${exportData.events.length} eventos`);

    exportData.legislativeActivities = await db.query.legislativeActivities.findMany();
    console.log(`✓ ${exportData.legislativeActivities.length} atividades legislativas`);

    exportData.documents = await db.query.documents.findMany();
    console.log(`✓ ${exportData.documents.length} documentos`);

    exportData.committees = await db.query.committees.findMany();
    console.log(`✓ ${exportData.committees.length} comissões`);

    exportData.committeeMembers = await db.select().from(schema.committeeMembers);
    console.log(`✓ ${exportData.committeeMembers.length} membros de comissões`);

    exportData.boards = await db.query.boards.findMany();
    console.log(`✓ ${exportData.boards.length} mesas diretoras`);

    exportData.boardMembers = await db.select().from(schema.boardMembers);
    console.log(`✓ ${exportData.boardMembers.length} membros da mesa diretora`);

    exportData.newsCategories = await db.query.newsCategories.findMany();
    console.log(`✓ ${exportData.newsCategories.length} categorias de notícias`);

    exportData.newsArticles = await db.query.newsArticles.findMany();
    console.log(`✓ ${exportData.newsArticles.length} notícias`);

    exportData.activityVotes = await db.select().from(schema.activityVotes);
    console.log(`✓ ${exportData.activityVotes.length} votos`);

    exportData.eventAttendance = await db.select().from(schema.eventAttendance);
    console.log(`✓ ${exportData.eventAttendance.length} presenças`);

    exportData.eventComments = await db.select().from(schema.eventComments);
    console.log(`✓ ${exportData.eventComments.length} comentários`);

    exportData.activityTimeline = await db.select().from(schema.activityTimeline);
    console.log(`✓ ${exportData.activityTimeline.length} entradas de timeline`);

    // Salvar em arquivo JSON
    const filename = `database-export-${new Date().toISOString().split('T')[0]}.json`;
    writeFileSync(filename, JSON.stringify(exportData, null, 2));

    console.log(`\n✅ Dados exportados para: ${filename}`);
    console.log('\n📋 Próximos passos:');
    console.log('1. Baixe o arquivo exportado');
    console.log('2. Use o script import-database.ts no ambiente de produção');
    console.log('3. Execute: tsx scripts/import-database.ts <nome-do-arquivo>\n');

  } catch (error) {
    console.error('\n❌ Erro ao exportar dados:', error);
    process.exit(1);
  }
}

exportDatabase();
