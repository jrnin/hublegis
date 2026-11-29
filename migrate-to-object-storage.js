import fs from 'fs';
import path from 'path';
import { Storage } from '@google-cloud/storage';

const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";

// Initialize Google Cloud Storage client
const storage = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
    type: "external_account",
    credential_source: {
      url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
      format: {
        type: "json",
        subject_token_field_name: "access_token",
      },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

const PUBLIC_BUCKET_PATH = process.env.PUBLIC_OBJECT_SEARCH_PATHS?.split(',')[0] || '';
const PRIVATE_BUCKET_PATH = process.env.PRIVATE_OBJECT_DIR || '';

function parseObjectPath(fullPath) {
  if (!fullPath.startsWith("/")) {
    fullPath = `/${fullPath}`;
  }
  const pathParts = fullPath.split("/");
  if (pathParts.length < 3) {
    throw new Error("Invalid path: must contain at least a bucket name");
  }
  const bucketName = pathParts[1];
  const objectName = pathParts.slice(2).join("/");
  return { bucketName, objectName };
}

async function uploadFileToStorage(localPath, objectPath, isPublic = true) {
  try {
    const fullObjectPath = isPublic 
      ? `${PUBLIC_BUCKET_PATH}/${objectPath}`
      : `${PRIVATE_BUCKET_PATH}/${objectPath}`;
    
    const { bucketName, objectName } = parseObjectPath(fullObjectPath);
    const bucket = storage.bucket(bucketName);
    const file = bucket.file(objectName);
    
    console.log(`Uploading ${localPath} to ${bucketName}/${objectName}`);
    
    const [exists] = await file.exists();
    if (exists) {
      console.log(`File already exists in storage: ${objectName}`);
      return `/public-objects/${objectPath}`;
    }
    
    await bucket.upload(localPath, {
      destination: objectName,
      metadata: {
        metadata: {
          'custom:aclPolicy': JSON.stringify({
            owner: 'system',
            visibility: isPublic ? 'public' : 'private'
          })
        }
      }
    });
    
    console.log(`Successfully uploaded: ${objectName}`);
    return isPublic ? `/public-objects/${objectPath}` : `/objects/${objectPath}`;
    
  } catch (error) {
    console.error(`Error uploading ${localPath}:`, error);
    return null;
  }
}

async function migrateFilesToObjectStorage() {
  const uploadsDir = 'backups/files/uploads';
  let migratedCount = 0;
  let errors = 0;
  const migrations = [];
  
  console.log('Starting file migration to Object Storage...');
  
  // Function to recursively process directory
  async function processDirectory(dirPath, relativePath = '') {
    const items = fs.readdirSync(dirPath, { withFileTypes: true });
    
    for (const item of items) {
      const fullPath = path.join(dirPath, item.name);
      const relativeFilePath = relativePath ? `${relativePath}/${item.name}` : item.name;
      
      if (item.isDirectory()) {
        await processDirectory(fullPath, relativeFilePath);
      } else if (item.isFile()) {
        // Determine if file should be public (news images) or private (other files)
        const isPublic = relativeFilePath.startsWith('news/');
        
        // Upload to object storage
        const objectPath = await uploadFileToStorage(fullPath, relativeFilePath, isPublic);
        
        if (objectPath) {
          migrations.push({
            oldPath: `uploads/${relativeFilePath}`,
            newPath: objectPath,
            isPublic
          });
          migratedCount++;
        } else {
          errors++;
        }
      }
    }
  }
  
  if (fs.existsSync(uploadsDir)) {
    await processDirectory(uploadsDir);
  }
  
  console.log(`\nMigration Summary:`);
  console.log(`Files migrated: ${migratedCount}`);
  console.log(`Errors: ${errors}`);
  
  // Save migration report
  fs.writeFileSync('migration-report.json', JSON.stringify(migrations, null, 2));
  console.log('Migration report saved to migration-report.json');
  
  return migrations;
}

export { migrateFilesToObjectStorage };

// Run migration if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  migrateFilesToObjectStorage().catch(console.error);
}