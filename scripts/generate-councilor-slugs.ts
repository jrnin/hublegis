/**
 * Script to generate slugs for existing councilors
 */
import { db } from '../server/db';
import { users } from '../shared/schema';
import { eq, isNull } from 'drizzle-orm';
import { generateUniqueSlug } from '../server/utils/slugGenerator';

async function generateCouncilorSlugs() {
  console.log('🚀 Iniciando geração de slugs para vereadores...');
  
  try {
    // Buscar todos os vereadores sem slug
    const councilors = await db
      .select()
      .from(users)
      .where(eq(users.role, 'councilor'));
    
    console.log(`📋 Encontrados ${councilors.length} vereadores`);
    
    // Buscar todos os slugs existentes para evitar duplicatas
    const existingSlugs = councilors
      .filter(c => c.slug)
      .map(c => c.slug!);
    
    // Gerar slugs para vereadores que não têm
    const updates = [];
    for (const councilor of councilors) {
      if (!councilor.slug) {
        const newSlug = generateUniqueSlug(councilor.name, existingSlugs);
        existingSlugs.push(newSlug); // Adicionar à lista para evitar duplicatas
        updates.push({ id: councilor.id, name: councilor.name, slug: newSlug });
      }
    }
    
    console.log(`🔧 Atualizando ${updates.length} vereadores com novos slugs`);
    
    // Atualizar no banco de dados
    for (const update of updates) {
      await db
        .update(users)
        .set({ slug: update.slug })
        .where(eq(users.id, update.id));
      
      console.log(`✅ ${update.name} -> ${update.slug}`);
    }
    
    console.log('🎉 Slugs gerados com sucesso!');
    
    // Verificar resultado
    const updatedCouncilors = await db
      .select({ name: users.name, slug: users.slug })
      .from(users)
      .where(eq(users.role, 'councilor'));
    
    console.log('\n📊 Resultado final:');
    updatedCouncilors.forEach(c => {
      console.log(`  ${c.name} -> /public/vereadores/${c.slug}`);
    });
    
  } catch (error) {
    console.error('❌ Erro ao gerar slugs:', error);
  }
}

// Executar script
generateCouncilorSlugs()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

export { generateCouncilorSlugs };