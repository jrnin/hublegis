import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { storage } from "./storage";
import { initializeMonitoring } from "./monitoring";
import { assertDevelopmentDatabase, simulated } from "./environment/policy";
import { registerSimulatedUploads } from "./environment/simulatedUploads";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { db } from "./db";
import { neon } from "@neondatabase/serverless";
import { surveys, documents } from "@shared/schema";
import { eq, isNull, or } from "drizzle-orm";
import { installPublicBodyGuard } from "./ouvidoriaEsic/publicHttp";
import { installPublicFormsBodyGuard } from "./publicForms/http";

const app = express();
installPublicBodyGuard(app);
installPublicFormsBodyGuard(app);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: false, limit: '50mb' }));

// Servir arquivos estáticos dos diretórios de uploads
app.use('/uploads', express.static('uploads'));

/**
 * Importa automaticamente o formulário do arquivo PesquisaPage.tsx para o banco de dados
 */
async function importSurveyFromCode() {
  try {
    // Verificar se o formulário já existe no banco
    const existingSurvey = await db
      .select()
      .from(surveys)
      .where(eq(surveys.title, "Orçamento Colaborativo"))
      .limit(1);

    if (existingSurvey.length > 0) {
      log("Formulário 'Orçamento Colaborativo' já existe no banco de dados");
      return;
    }

    // Formulário do arquivo PesquisaPage.tsx
    const pesquisaFormJson = {
      "locale": "pt-br",
      "pages": [
        {
          "name": "page1",
          "title": "Orçamento Colaborativo",
          "description": "Prevista no § 2.º do Artigo 165 da Constituição Federal e no artigo 4.º da Lei Complementar n.º 101/2000 (Lei de Responsabilidade Fiscal), a Lei de Diretrizes Orçamentárias – LDO, é uma das peças de planejamento orçamentário, constantes no ordenamento jurídico para a organização do Estado brasileiro.",
          "elements": [
            {
              "type": "text",
              "name": "question1",
              "title": "Informe seu Nome"
            },
            {
              "type": "text",
              "name": "question2",
              "title": "Qual o seu melhor e-mail?",
              "inputType": "email"
            }
          ]
        },
        {
          "name": "page2",
          "elements": [
            {
              "type": "checkbox",
              "name": "question3",
              "title": "Áreas de ação da Administração Pública",
              "choices": [
                {
                  "value": "Item 1",
                  "text": "Assistência Social"
                },
                {
                  "value": "Item 2",
                  "text": "Comunicação"
                },
                {
                  "value": "Item 3",
                  "text": "Desenvolvimento Sustentável"
                },
                {
                  "value": "Item 4",
                  "text": "Saúde"
                },
                {
                  "value": "Item 5",
                  "text": "Educação"
                },
                {
                  "value": "Item 6",
                  "text": "Agricultura"
                },
                {
                  "value": "Item 7",
                  "text": "Cultura"
                },
                {
                  "value": "Item 8",
                  "text": "Esporte e Lazer"
                }
              ],
              "showSelectAllItem": true,
              "selectAllText": "Selecionar todos"
            }
          ]
        },
        {
          "name": "page3",
          "elements": [
            {
              "type": "dropdown",
              "name": "question4",
              "title": "Escolha o Ano",
              "choices": [
                {
                  "value": "Item 1",
                  "text": "2026"
                },
                {
                  "value": "Item 2",
                  "text": "2025"
                }
              ]
            }
          ]
        },
        {
          "name": "page4",
          "elements": [
            {
              "type": "comment",
              "name": "question5",
              "title": "Sugestão Adicional"
            }
          ]
        }
      ],
      "headerView": "advanced"
    };

    // Criar o formulário no banco de dados
    const [newSurvey] = await db
      .insert(surveys)
      .values({
        title: "Orçamento Colaborativo",
        description: "Pesquisa sobre orçamento participativo e prioridades da administração pública municipal",
        surveyJson: JSON.stringify(pesquisaFormJson),
        isActive: true,
        createdBy: "root"
      })
      .returning();

    log(`Formulário 'Orçamento Colaborativo' importado automaticamente para o banco (ID: ${newSurvey.id})`);

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";
    log(`Erro ao importar formulário automaticamente: ${errorMessage}`);
  }
}

/**
 * Configura um usuário root para administração do sistema
 */
async function setupRootUser() {
  try {
    // Credenciais do usuário root (fixas para este usuário especial)
    const rootEmail = "root@sistema-legislativo.com";
    const rootPassword = "admin@123"; // Senha padrão inicial que pode ser alterada depois
    
    // Verificar se o usuário root já existe
    const existingUser = await storage.getUserByEmail(rootEmail);
    
    if (existingUser) {
      log("Usuário root já existe no sistema");
      return;
    }
    
    // Criar usuário root
    log("Criando usuário root administrativo...");
    
    // Gerar ID e hash da senha
    const userId = "root";
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(rootPassword, salt);
    
    // Criar usuário com atributos específicos
    await storage.createUser({
      id: userId,
      name: "Administrador do Sistema",
      email: rootEmail,
      password: hashedPassword,
      role: "admin", // Nível máximo de acesso
      email_verified: true // Já verificado
    });
    
    log("Usuário root criado com sucesso");
    log("Email: root@sistema-legislativo.com");
    log("Senha: admin@123");
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";
    log(`Erro ao criar usuário root: ${errorMessage}`);
  }
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse && !path.startsWith("/api/public/manifestations")
          && !/^\/api\/session-reports\/\d+\/(?:ai|audio)(?:\/|$)/.test(path)) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

/**
 * Verificação de datas nos documentos (placeholder mantido para compatibilidade)
 */
async function fixNullDocumentDates() {
  // As datas são corrigidas em tempo real via patchDocumentDates no storage.ts
  // O driver Neon HTTP retorna Invalid Date para timestamps PostgreSQL;
  // patchDocumentDates faz re-fetch com ::text casting para corrigir.
  log("Verificação de datas nulas em documentos concluída");
}

/**
 * Corrige sequências de ID desincronizadas no PostgreSQL.
 * Ocorre quando dados são importados sem atualizar as sequences (nextval parte de 1
 * mas a tabela já tem registros com IDs maiores → erro de chave duplicada).
 */
async function fixSequences() {
  try {
    const sql = neon(process.env.DATABASE_URL!);
    const tables = [
      { seq: "events_id_seq", table: "events" },
      { seq: "legislative_activities_id_seq", table: "legislative_activities" },
      { seq: "documents_id_seq", table: "documents" },
      { seq: "legislatures_id_seq", table: "legislatures" },
      { seq: "committees_id_seq", table: "committees" },
      { seq: "news_articles_id_seq", table: "news_articles" },
      { seq: "news_categories_id_seq", table: "news_categories" },
      { seq: "news_comments_id_seq", table: "news_comments" },
      { seq: "event_comments_id_seq", table: "event_comments" },
      { seq: "event_attendance_id_seq", table: "event_attendance" },
      { seq: "event_images_id_seq", table: "event_images" },
      { seq: "event_timeline_id_seq", table: "event_timeline" },
      { seq: "event_activity_documents_id_seq", table: "event_activity_documents" },
      { seq: "activity_timeline_id_seq", table: "activity_timeline" },
      { seq: "activity_votes_id_seq", table: "activity_votes" },
      { seq: "document_votes_id_seq", table: "document_votes" },
      { seq: "board_members_id_seq", table: "board_members" },
      { seq: "boards_id_seq", table: "boards" },
      { seq: "committee_activity_approvals_id_seq", table: "committee_activity_approvals" },
      { seq: "surveys_id_seq", table: "surveys" },
      { seq: "survey_responses_id_seq", table: "survey_responses" },
    ];

    for (const { seq, table } of tables) {
      await sql(`SELECT setval('${seq}', COALESCE((SELECT MAX(id) FROM ${table}), 1))`);
    }

    log("Sequências de ID sincronizadas com sucesso");
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    log(`Aviso: não foi possível sincronizar sequências: ${msg}`);
  }
}

(async () => {
  if (simulated()) {
    const rows = await neon(process.env.DATABASE_URL!)("SELECT current_database()::text AS name");
    assertDevelopmentDatabase(rows[0]?.name);
  } else {
    await initializeMonitoring();
  }
  registerSimulatedUploads(app);
  
  const server = await registerRoutes(app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // ALWAYS serve the app on port 5000
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = 5000;
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true,
  }, () => {
    log(`serving on port ${port}`);
  });
})();
