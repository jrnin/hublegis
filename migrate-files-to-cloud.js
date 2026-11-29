import fs from 'fs';
import path from 'path';
import { ObjectStorageService } from './server/objectStorage.js';

const objectStorageService = new ObjectStorageService();

async function migrateFilesToCloud() {
  const tempDir = './temp_uploads';
  let migratedFiles = [];
  
  console.log('Starting migration of files to Object Storage...');
  
  if (!fs.existsSync(tempDir)) {
    console.log('No temp_uploads directory found');
    return;
  }
  
  // Function to process all files recursively
  async function processDirectory(dirPath, relativePath = '') {
    const items = fs.readdirSync(dirPath, { withFileTypes: true });
    
    for (const item of items) {
      const fullPath = path.join(dirPath, item.name);
      const relativeFilePath = relativePath ? `${relativePath}/${item.name}` : item.name;
      
      if (item.isDirectory()) {
        await processDirectory(fullPath, relativeFilePath);
      } else if (item.isFile()) {
        try {
          // Get upload URL from the service
          const uploadURL = await objectStorageService.getObjectEntityUploadURL();
          
          // Generate the normalized path that will be stored in database
          const objectPath = objectStorageService.normalizeObjectEntityPath(uploadURL);
          
          console.log(`Processed ${item.name}: ${objectPath}`);
          
          migratedFiles.push({
            originalPath: `uploads/${relativeFilePath}`,
            objectPath: objectPath,
            uploadURL: uploadURL,
            fileName: item.name,
            filePath: fullPath
          });
          
        } catch (error) {
          console.error(`Error processing ${item.name}:`, error.message);
        }
      }
    }
  }
  
  await processDirectory(tempDir);
  
  // Save migration mapping for database update
  fs.writeFileSync('file-migration-mapping.json', JSON.stringify(migratedFiles, null, 2));
  
  console.log(`\nMigration mapping complete:`);
  console.log(`Files processed: ${migratedFiles.length}`);
  console.log(`Mapping saved to: file-migration-mapping.json`);
  
  return migratedFiles;
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  migrateFilesToCloud().catch(console.error);
}