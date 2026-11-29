# 🚀 Guia de Migração de Dados para Produção

Este guia explica como migrar seus dados do banco de desenvolvimento para o banco de produção no Replit.

## 📋 Visão Geral

No Replit, o banco de dados de **desenvolvimento** (local) é separado do banco de **produção**. Quando você faz o deploy, apenas a estrutura das tabelas é criada automaticamente - os dados precisam ser migrados manualmente.

## ✅ Método 1: Exportação e Importação via Scripts (Recomendado)

### Passo 1: Exportar dados do desenvolvimento

No ambiente de **desenvolvimento**, execute:

```bash
tsx scripts/export-database.ts
```

Isso criará um arquivo `database-export-YYYY-MM-DD.json` com todos os dados.

### Passo 2: Baixar o arquivo exportado

1. Localize o arquivo exportado no explorador de arquivos do Replit
2. Clique com botão direito > Download
3. Salve em seu computador

### Passo 3: Importar no ambiente de produção

1. Acesse seu projeto **publicado** no Replit
2. Faça upload do arquivo JSON baixado
3. Execute:

```bash
tsx scripts/import-database.ts database-export-YYYY-MM-DD.json
```

## 🔧 Método 2: Migração Direta (Avançado)

Se você tiver acesso às credenciais do banco de produção:

### Passo 1: Obter URL do banco de produção

1. Acesse o painel de **Deploy/Production** no Replit
2. Vá em **Database** 
3. Copie a `DATABASE_URL` de produção

### Passo 2: Configurar variável de ambiente

```bash
export PROD_DATABASE_URL="postgresql://user:password@host/database"
```

### Passo 3: Executar migração

```bash
tsx scripts/migrate-to-production.ts
```

## 📦 Migração de Arquivos do Object Storage

Os arquivos (fotos, documentos PDF, etc.) do Object Storage **não são migrados automaticamente**.

### Opções para migrar arquivos:

#### Opção 1: Usar o painel do Object Storage
1. Acesse o **Object Storage** no Replit
2. Baixe os arquivos do ambiente de desenvolvimento
3. Faça upload no ambiente de produção

#### Opção 2: Copiar via código
Se os dois ambientes usam o mesmo bucket do Google Cloud Storage, os arquivos já estarão disponíveis.

### Diretórios importantes:
- `/public/avatars/` - Fotos dos vereadores
- `/public/legislative-documents/` - Documentos legislativos públicos
- `/public/news-images/` - Imagens das notícias
- `/.private/` - Arquivos privados

## ⚙️ Configurações Importantes

Após a migração, verifique as seguintes variáveis de ambiente no **ambiente de produção**:

- `DATABASE_URL` - Já configurada automaticamente
- `DEFAULT_OBJECT_STORAGE_BUCKET_ID` - ID do bucket de produção
- `GOOGLE_API_KEY` - Para integração com YouTube
- Outras chaves de API conforme necessário

## 🔍 Verificação

Após a migração, verifique se os dados foram importados corretamente:

1. Acesse o painel administrativo do site publicado
2. Verifique se usuários, vereadores e notícias estão presentes
3. Teste o login com suas credenciais
4. Verifique se as imagens estão sendo exibidas

## ❓ Problemas Comuns

### "Erro ao conectar ao banco de produção"
- Verifique se a `PROD_DATABASE_URL` está correta
- Certifique-se de que está usando a URL do banco de **produção**, não desenvolvimento

### "Imagens não aparecem"
- Migre os arquivos do Object Storage manualmente
- Verifique se as variáveis `DEFAULT_OBJECT_STORAGE_BUCKET_ID` e `PUBLIC_OBJECT_SEARCH_PATHS` estão configuradas

### "Conflitos ao importar dados"
- O script usa `onConflictDoNothing()`, então registros duplicados são ignorados
- Se necessário, limpe o banco de produção antes da importação

## 📞 Suporte

Se encontrar problemas durante a migração, verifique:
1. Os logs de erro no console
2. Se todas as tabelas foram criadas (rode `npm run db:push` se necessário)
3. Se as credenciais do banco estão corretas

---

**Importante:** Sempre faça backup dos dados antes de qualquer migração!
