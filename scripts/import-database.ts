import { db } from '../server/db';
import * as schema from '../shared/schema';
import { readFileSync } from 'fs';

// Função para converter strings de data de volta para objetos Date
function convertDates(obj: any): any {
  if (obj === null || obj === undefined) return obj;
  
  if (Array.isArray(obj)) {
    return obj.map(item => convertDates(item));
  }
  
  if (typeof obj === 'object') {
    const newObj: any = {};
    for (const [key, value] of Object.entries(obj)) {
      // Converter strings que parecem datas ISO para objetos Date
      if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) {
        newObj[key] = new Date(value);
      } else if (typeof value === 'object') {
        newObj[key] = convertDates(value);
      } else {
        newObj[key] = value;
      }
    }
    return newObj;
  }
  
  return obj;
}

async function importDatabase() {
  const filename = process.argv[2];

  if (!filename) {
    console.error('❌ Erro: Especifique o arquivo de exportação');
    console.log('\nUso: tsx scripts/import-database.ts <arquivo-exportado.json>\n');
    process.exit(1);
  }

  console.log(`📥 Importando dados de: ${filename}\n`);

  try {
    // Ler arquivo JSON
    const rawData = JSON.parse(readFileSync(filename, 'utf-8'));
    
    // Converter strings de data para objetos Date
    const data = convertDates(rawData);

    // Importar cada tabela na ordem correta (respeitando dependências)
    
    // 1. Legislaturas (não tem dependências)
    if (data.legislatures?.length > 0) {
      console.log('📋 Importando legislaturas...');
      await db.insert(schema.legislatures).values(data.legislatures).onConflictDoNothing();
      console.log(`   ✓ ${data.legislatures.length} legislaturas importadas`);
    }

    // 2. Usuários (não tem dependências)
    if (data.users?.length > 0) {
      console.log('👥 Importando usuários...');
      await db.insert(schema.users).values(data.users).onConflictDoNothing();
      console.log(`   ✓ ${data.users.length} usuários importados`);
    }

    // 3. Eventos (depende de legislaturas)
    if (data.events?.length > 0) {
      console.log('📅 Importando eventos...');
      await db.insert(schema.events).values(data.events).onConflictDoNothing();
      console.log(`   ✓ ${data.events.length} eventos importados`);
    }

    // 4. Atividades Legislativas (depende de usuários e legislaturas)
    if (data.legislativeActivities?.length > 0) {
      console.log('📜 Importando atividades legislativas...');
      await db.insert(schema.legislativeActivities).values(data.legislativeActivities).onConflictDoNothing();
      console.log(`   ✓ ${data.legislativeActivities.length} atividades importadas`);
    }

    // 5. Documentos (depende de atividades e usuários)
    if (data.documents?.length > 0) {
      console.log('📄 Importando documentos...');
      await db.insert(schema.documents).values(data.documents).onConflictDoNothing();
      console.log(`   ✓ ${data.documents.length} documentos importados`);
    }

    // 6. Comissões (depende de legislaturas)
    if (data.committees?.length > 0) {
      console.log('🏛️ Importando comissões...');
      await db.insert(schema.committees).values(data.committees).onConflictDoNothing();
      console.log(`   ✓ ${data.committees.length} comissões importadas`);
    }

    // 7. Membros de Comissões (depende de comissões e usuários)
    if (data.committeeMembers?.length > 0) {
      console.log('👔 Importando membros de comissões...');
      await db.insert(schema.committeeMembers).values(data.committeeMembers).onConflictDoNothing();
      console.log(`   ✓ ${data.committeeMembers.length} membros importados`);
    }

    // 8. Mesa Diretora (depende de legislaturas)
    if (data.boards?.length > 0) {
      console.log('🏢 Importando mesa diretora...');
      await db.insert(schema.boards).values(data.boards).onConflictDoNothing();
      console.log(`   ✓ ${data.boards.length} mesas diretoras importadas`);
    }

    // 9. Membros da Mesa Diretora (depende de boards e usuários)
    if (data.boardMembers?.length > 0) {
      console.log('👨‍💼 Importando membros da mesa diretora...');
      await db.insert(schema.boardMembers).values(data.boardMembers).onConflictDoNothing();
      console.log(`   ✓ ${data.boardMembers.length} membros importados`);
    }

    // 10. Categorias de Notícias
    if (data.newsCategories?.length > 0) {
      console.log('📰 Importando categorias de notícias...');
      await db.insert(schema.newsCategories).values(data.newsCategories).onConflictDoNothing();
      console.log(`   ✓ ${data.newsCategories.length} categorias importadas`);
    }

    // 11. Notícias (depende de categorias e usuários)
    if (data.newsArticles?.length > 0) {
      console.log('📰 Importando notícias...');
      await db.insert(schema.newsArticles).values(data.newsArticles).onConflictDoNothing();
      console.log(`   ✓ ${data.newsArticles.length} notícias importadas`);
    }

    // 12. Votos (depende de atividades, eventos e usuários)
    if (data.activityVotes?.length > 0) {
      console.log('🗳️ Importando votos...');
      await db.insert(schema.activityVotes).values(data.activityVotes).onConflictDoNothing();
      console.log(`   ✓ ${data.activityVotes.length} votos importados`);
    }

    // 13. Presenças (depende de eventos e usuários)
    if (data.eventAttendance?.length > 0) {
      console.log('✋ Importando presenças...');
      await db.insert(schema.eventAttendance).values(data.eventAttendance).onConflictDoNothing();
      console.log(`   ✓ ${data.eventAttendance.length} presenças importadas`);
    }

    // 14. Comentários (depende de eventos e usuários)
    if (data.eventComments?.length > 0) {
      console.log('💬 Importando comentários...');
      await db.insert(schema.eventComments).values(data.eventComments).onConflictDoNothing();
      console.log(`   ✓ ${data.eventComments.length} comentários importados`);
    }

    // 15. Timeline (depende de atividades e usuários)
    if (data.activityTimeline?.length > 0) {
      console.log('⏱️ Importando timeline...');
      await db.insert(schema.activityTimeline).values(data.activityTimeline).onConflictDoNothing();
      console.log(`   ✓ ${data.activityTimeline.length} entradas importadas`);
    }

    console.log('\n✅ Importação concluída com sucesso!');
    console.log('\n⚠️ Lembrete: Os arquivos do Object Storage devem ser copiados manualmente.\n');

  } catch (error) {
    console.error('\n❌ Erro ao importar dados:', error);
    process.exit(1);
  }
}

importDatabase();
