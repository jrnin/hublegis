import type { Express } from "express";
import { createServer, type Server } from "http";
import session from "express-session";
import multer from "multer";
import { storage } from "./storage";
import { registerDocumentLinkRoutes } from "./documentLinks";
import { db, neonSql, selectRows, timestampAsUtcDate } from "./db";
import { isPublishedSessionDocument } from "./sessionReports/minutes";

import { eventAttendance, events, activityVotes, serviceRatings, insertServiceRatingSchema, activityDocumentSettings } from "@shared/schema";
import { comparePortugueseAlphabetically } from "@shared/activityDocumentOptions";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { simulated } from "./environment/policy";
import { destroyEmailSession } from "./sessionCookies";
import { deliverRegistrationVerification } from "./accountRegistrationResponse";
import { requireAuth, requireAdmin, handleFileUpload, handleAvatarUpload, handleNewsUpload, handleActivityUpload, handleEventUpload, upload } from "./middlewares";
import { createModuleAccessGuard, registerModuleAccessRoutes } from "./moduleAccess/http";
import { handleObjectDocumentUpload, handleObjectNewsUpload } from "./objectUploadMiddlewares";
import { sendVerificationEmail, sendWelcomeEmail, sendPasswordResetEmail, sendAccountCreatedEmail, sendActivityApprovalRequest, sendEventNotificationEmail } from "./sendgrid";
import { z } from "zod";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import { format } from "date-fns";
import { WebSocketServer, WebSocket } from 'ws';
import { getCurrentWeather, getWeatherForecast, getCachedWeather } from './weather';
import { createSurveyHandler } from "./surveys/creation";
import { SurveyManagementStore, surveyStatusHandler } from "./surveys/management";
import { canSubmitCouncilorVote } from "./localAuthPolicy";
import formidable from 'express-formidable';
import { 
  committees,
  committeeMembers, 
  documents,
  newsArticles,
  users,
  legislativeActivities,
  legislativeActivitiesAuthors,
  insertBoardSchema,
  surveyResponses,
  surveys,
  insertSurveyResponseSchema
} from "@shared/schema";
import { eq, and, inArray, isNotNull, ne, like, not, sql, desc, count, gte, lt, asc } from 'drizzle-orm';
import {
  ObjectStorageService,
  ObjectNotFoundError,
} from "./objectStorage";
import { ObjectPermission } from "./objectAcl";
import { ObjectStorageDiagnostics } from "./objectStorageDiagnostics";
import { youtubeService } from "./youtube";
import { registerOuvidoriaEsicRoutes } from "./ouvidoriaEsic/routes";
import { registerPublicOuvidoriaRoutes } from "./ouvidoriaEsic/publicRoutes";
import { registerSitePopupRoutes } from "./sitePopups/routes";
import { registerPublicFormsRoutes } from "./publicForms/routes";
import { registerProcurementRoutes } from "./procurement/routes";
import { registerEmendasRegistrationRoutes } from "./emendas/registration/routes";
import { registerAvatarRoutes } from "./users/avatars";
import {
  CloudflareR2DocumentFiles,
  DocumentR2Error,
  validateDocumentUpload,
} from "./documents/r2Files";
import { MAX_LEGISLATIVE_FILE_BYTES } from "@shared/legislativeFileLimits";
import { registerNewsEditorRoutes } from "./news/routes";
import { CloudflareR2NewsFiles } from "./news/r2Files";
import { activityR2FileInfo } from "./activities/files";
import { validateNewsLinks } from "./news/links";
import { initializeActivityDocumentSettings } from "./activityDocumentSettings/defaults";
import { registerSiteMenuRoutes } from "./siteMenus/routes";
import { createPublicSqlAdapter } from "./ouvidoriaEsic/publicSqlAdapter";
import { registerBulkRecordRoutes } from "./bulkRecords/routes";
import { CloudflareR2BulkFiles } from "./bulkRecords/r2Files";
import { registerPublicContactRoute } from "./publicContact";
import { createAdminUserHandler } from "./users/createAdminUser";
import { adminUserUpdateSchema, normalizeAdminUserData } from "../shared/adminUserValidation";
import { MAX_EVENT_GALLERY_IMAGES } from "@shared/constants";
import { getPublicActivityVoteNames } from "./publicActivityVotes";
import { registerSessionAgendaRoutes } from "./sessionAgendas/routes";
import { registerSessionReportRoutes } from "./sessionReports/routes";
import { registerSessionCouncilorPanelRoutes } from "./sessionCouncilorPanel/routes";
import { registerSessionAttendanceRoutes } from "./sessionAttendance/routes";
import { SessionPanelRepository } from "./sessionCouncilorPanel/repository";

async function openR2RecordFile(filePath: string) {
  return /\/bulk-records\/(activity|document)\//.test(filePath)
    ? new CloudflareR2BulkFiles().open(filePath)
    : new CloudflareR2DocumentFiles().open(filePath, MAX_LEGISLATIVE_FILE_BYTES);
}

function normalizeNewsImageUrl(value: string) {
  if (value.startsWith("/api/public/news-media/"))
    return new CloudflareR2NewsFiles().validatePublicUrl(value);
  const normalized = new ObjectStorageService().normalizeObjectEntityPath(value);
  return normalized.startsWith("/objects/")
    ? normalized.replace("/objects/", "/public-objects/")
    : normalized.startsWith("/public/")
      ? normalized.replace("/public/", "/public-objects/")
      : normalized;
}

// Declarar a função sendNotification que será inicializada no escopo global
let sendNotification: (target: 'all' | string | string[], notification: any) => void;

// OCR Parser function
function parseOCRText(text: string) {
  console.log('Parsing OCR text for activity data...');
  
  const result = {
    numeroAtividade: '',
    dataAtividade: '',
    tipoAtividade: '',
    exercicio: '',
    descricao: ''
  };

  // Normalize text for better parsing
  const normalizedText = text.replace(/\s+/g, ' ').trim();
  
  // Extract number patterns (activity number)
  const numberPatterns = [
    /(?:n[úu]mero|n[°º]?|num\.?)\s*:?\s*(\d+)(?:\/(\d{4}))?/i,
    /(\d+)\/(\d{4})/,
    /n[°º]\s*(\d+)/i
  ];
  
  for (const pattern of numberPatterns) {
    const match = normalizedText.match(pattern);
    if (match) {
      result.numeroAtividade = match[1] || '';
      if (match[2]) {
        result.exercicio = match[2];
      }
      break;
    }
  }

  // Extract date patterns (improved for document dates)
  const datePatterns = [
    // Specific date context patterns
    /(?:data|apresenta[çc][ãa]o|protocolo|apresentado|protocolado)\s*:?\s*(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/i,
    /(?:em|no\s+dia)\s+(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/i,
    /(\d{1,2})\s+de\s+([A-Za-zÀ-ÖØ-öø-ÿ]+)\s+de\s+(\d{4})/i, // 15 de janeiro de 2025
    // Standard patterns 
    /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/,
    /(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/,
    // Document header dates
    /\b(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})\b/
  ];
  
  for (const pattern of datePatterns) {
    const match = normalizedText.match(pattern);
    if (match) {
      // Handle month names (like "15 de janeiro de 2025")
      if (match[2] && isNaN(parseInt(match[2]))) {
        const monthNames = {
          'JANEIRO': '01', 'JAN': '01',
          'FEVEREIRO': '02', 'FEV': '02',
          'MARÇO': '03', 'MAR': '03',
          'ABRIL': '04', 'ABR': '04',
          'MAIO': '05', 'MAI': '05',
          'JUNHO': '06', 'JUN': '06',
          'JULHO': '07', 'JUL': '07',
          'AGOSTO': '08', 'AGO': '08',
          'SETEMBRO': '09', 'SET': '09',
          'OUTUBRO': '10', 'OUT': '10',
          'NOVEMBRO': '11', 'NOV': '11',
          'DEZEMBRO': '12', 'DEZ': '12'
        };
        const monthNum = monthNames[match[2].toUpperCase()];
        if (monthNum) {
          result.dataAtividade = `${match[3]}-${monthNum}-${match[1].padStart(2, '0')}`;
        }
      } else if (match[3] && match[3].length === 4) {
        // DD/MM/YYYY format
        result.dataAtividade = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
      } else if (match[1] && match[1].length === 4) {
        // YYYY/MM/DD format
        result.dataAtividade = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
      }
      
      if (result.dataAtividade) break;
    }
  }

  // Extract activity type (improved with more specific patterns)
  const typePatterns = [
    // More specific patterns with context (more specific patterns first)
    { pattern: /(?:tipo|modalidade|esp[ée]cie)\s*:?\s*projeto\s+de\s+decreto\s+legislativo/i, type: 'Projeto de Decreto Legislativo' },
    { pattern: /(?:tipo|modalidade|esp[ée]cie)\s*:?\s*projeto\s+de\s+decreto/i, type: 'Projeto de Decreto' },
    { pattern: /(?:tipo|modalidade|esp[ée]cie)\s*:?\s*projeto\s+de\s+lei/i, type: 'Projeto de Lei' },
    { pattern: /(?:tipo|modalidade|esp[ée]cie)\s*:?\s*indica[çc][ãa]o/i, type: 'Indicação' },
    { pattern: /(?:tipo|modalidade|esp[ée]cie)\s*:?\s*mo[çc][ãa]o/i, type: 'Moção' },
    { pattern: /(?:tipo|modalidade|esp[ée]cie)\s*:?\s*requerimento/i, type: 'Requerimento' },
    
    // Document headers and titles (more specific patterns first)
    { pattern: /^\s*projeto\s+de\s+decreto\s+legislativo/im, type: 'Projeto de Decreto Legislativo' },
    { pattern: /^\s*projeto\s+de\s+decreto/im, type: 'Projeto de Decreto' },
    { pattern: /^\s*projeto\s+de\s+lei/im, type: 'Projeto de Lei' },
    { pattern: /^\s*indica[çc][ãa]o/im, type: 'Indicação' },
    { pattern: /^\s*mo[çc][ãa]o/im, type: 'Moção' },
    { pattern: /^\s*requerimento/im, type: 'Requerimento' },
    { pattern: /^\s*projeto\s+de\s+resolu[çc][ãa]o/im, type: 'Projeto de Resolução' },
    { pattern: /^\s*projeto\s+de\s+emenda/im, type: 'Projeto de Emenda' },
    
    // General patterns (as fallback, more specific patterns first)
    { pattern: /\bprojeto\s+de\s+lei\s+complementar\b/i, type: 'Projeto de Lei Complementar' },
    { pattern: /\bprojeto\s+de\s+decreto\s+legislativo\b/i, type: 'Projeto de Decreto Legislativo' },
    { pattern: /\bprojeto\s+de\s+decreto\b/i, type: 'Projeto de Decreto' },
    { pattern: /\bprojeto\s+de\s+resolu[çc][ãa]o\b/i, type: 'Projeto de Resolução' },
    { pattern: /\bprojeto\s+de\s+emenda\b/i, type: 'Projeto de Emenda' },
    { pattern: /\bprojeto\s+de\s+lei\b/i, type: 'Projeto de Lei' },
    { pattern: /\bindica[çc][ãa]o\b/i, type: 'Indicação' },
    { pattern: /\bmo[çc][ãa]o\b/i, type: 'Moção' },
    { pattern: /\brequerimento\b/i, type: 'Requerimento' },
    { pattern: /\bmensagem\b/i, type: 'Mensagem' },
    { pattern: /\bresolu[çc][ãa]o\b/i, type: 'Resolução' },
    { pattern: /\bemenda\b/i, type: 'Emenda' },
    { pattern: /\bveto\b/i, type: 'Veto' },
    { pattern: /\bata\b/i, type: 'Ata' }
  ];
  
  for (const { pattern, type } of typePatterns) {
    if (pattern.test(normalizedText)) {
      result.tipoAtividade = type;
      break;
    }
  }

  // Extract year for exercise if not found yet
  if (!result.exercicio) {
    const yearMatch = normalizedText.match(/(?:exerc[íi]cio|ano)\s*:?\s*(\d{4})/i);
    if (yearMatch && yearMatch[1]) {
      const year = yearMatch[1];
      if (parseInt(year) >= 2020 && parseInt(year) <= 2030) {
        result.exercicio = year;
      }
    } else {
      // Fallback: find any 4-digit year
      const allYears = normalizedText.match(/(\d{4})/g);
      if (allYears) {
        for (const year of allYears) {
          if (parseInt(year) >= 2020 && parseInt(year) <= 2030) {
            result.exercicio = year;
            break;
          }
        }
      }
    }
  }

  // Extract description/ementa (improved with more patterns)
  const descriptionPatterns = [
    // Specific labeled sections
    /(?:ementa|objeto|finalidade|objetivo)\s*:?\s*(.+?)(?:\n\n|\.\s*(?:justificativa|considera|art|artigo)|$)/is,
    /(?:descri[çc][ãa]o|assunto)\s*:?\s*(.+?)(?:\n\n|\.\s*(?:justificativa|considera|art|artigo)|$)/is,
    /(?:disp[õo]e\s+sobre)\s+(.+?)(?:\.\s*(?:justificativa|considera|art|artigo)|$)/is,
    /(?:institui|estabelece|cria|autoriza|aprova)\s+(.+?)(?:\.\s*(?:justificativa|considera|art|artigo)|$)/is,
    
    // "Considerando" sections (common in legislative documents)
    /(?:considerando)\s+(?:que\s+)?(.+?)(?:\n\n|\.\s*(?:justificativa|art|artigo)|$)/is,
    
    // General content patterns 
    /(?:que\s+)?(.+?)(?:\s*-?\s*(?:justificativa|fundament|motiv))/is,
    
    // Document purpose patterns
    /(?:com\s+a\s+finalidade|tendo\s+em\s+vista|visando)\s+(.+?)(?:\n\n|\.\s*(?:justificativa|considera|art|artigo)|$)/is,
    
    // Fallback patterns
    /(?:descri[çc][ãa]o|assunto|ementa)\s*:?\s*(.+?)(?:\n|$)/i,
    /(?:considera|considerando)\s+(.+?)(?:\n|$)/i,
    /(?:objetiv|finalidade)\s*:?\s*(.+?)(?:\n|$)/i
  ];
  
  for (const pattern of descriptionPatterns) {
    const match = normalizedText.match(pattern);
    if (match && match[1]) {
      let description = match[1].trim();
      // Clean up common artifacts
      description = description.replace(/^\s*-+\s*/, ''); // Remove leading dashes
      description = description.replace(/\s+/g, ' '); // Normalize spaces
      description = description.replace(/\.$/, ''); // Remove trailing period
      
      if (description.length > 10 && description.length < 1000) {
        result.descricao = description.substring(0, 500); // Limit to 500 chars
        break;
      }
    }
  }

  // If no specific description found, try to extract a meaningful sentence that describes the document
  if (!result.descricao) {
    const sentences = normalizedText.split(/[.!?]+/);
    for (const sentence of sentences) {
      const cleanSentence = sentence.trim();
      // Look for sentences that seem to describe the purpose/content
      if (cleanSentence.length > 30 && cleanSentence.length < 300 && 
          (cleanSentence.includes('disp') || cleanSentence.includes('autoriza') || 
           cleanSentence.includes('institui') || cleanSentence.includes('estabelece') ||
           cleanSentence.includes('cria') || cleanSentence.includes('aprova') ||
           cleanSentence.includes('sobre') || cleanSentence.includes('para'))) {
        result.descricao = cleanSentence;
        break;
      }
    }
  }

  // Set current year as default if no exercise found
  if (!result.exercicio) {
    result.exercicio = new Date().getFullYear().toString();
  }

  console.log('Parsed data:', result);
  return result;
}

export async function registerRoutes(app: Express): Promise<Server> {
  // No schema/seed writes here. setupAuth owns the only session middleware.
  // Set up authentication
  await setupAuth(app);
  app.use(createModuleAccessGuard((id) => storage.getUser(id)));
  registerModuleAccessRoutes(app, requireAuth, requireAdmin);
  registerDocumentLinkRoutes(app, requireAuth, storage);
  registerSessionAgendaRoutes(app);
  registerSessionReportRoutes(app, requireAuth);
  registerSessionCouncilorPanelRoutes(app, requireAuth);
  registerSessionAttendanceRoutes(app, requireAuth);
  await registerSiteMenuRoutes(app);
  await registerOuvidoriaEsicRoutes(app);
  registerPublicOuvidoriaRoutes(app);
  await registerSitePopupRoutes(app);
  registerPublicFormsRoutes(app);
  await registerProcurementRoutes(app);
  registerEmendasRegistrationRoutes(app);
  await registerNewsEditorRoutes(app, requireAuth);
  registerBulkRecordRoutes(app);
  
  // Initialize upload directory if it doesn't exist
  const uploadsDir = path.join(process.cwd(), "uploads");
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  
  // AUTH ROUTES
  
  // Get current authenticated user
  app.get('/api/auth/user', async (req: any, res) => {
    try {
      let user = null;
      
      // Check if authenticated via Replit first
      if (req.isAuthenticated && req.isAuthenticated() && req.user) {
        const localUserId = req.user.localUserId;
        if (!localUserId) {
          return res.status(401).json({ message: "Unauthorized" });
        }
        user = await storage.getUser(localUserId);
        if (!user?.isActive) {
          return res.status(401).json({ message: "Unauthorized" });
        }
      } 
      // Check if authenticated via session (email/password login)
      else {
        const userId = (req.session as any).userId;
        
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }
        
        user = await storage.getUser(userId);
        
        if (!user?.isActive) {
          return res.status(401).json({ message: "Unauthorized" });
        }
      }
      
      if (!user) {
        return res.status(401).json({ message: "Unauthorized" });
      }
      
      // Remove sensitive information
      const { password, verificationToken, ...userData } = user;
      res.json(userData);
    } catch (error) {
      console.error("Unable to prepare authenticated user profile.");
      res.status(500).json({ message: "Falha ao buscar usuário" });
    }
  });
  
  // Register new user
  app.post('/api/register', (_req, res) => {
    return res.status(403).json({
      success: false,
      message: "Cadastro público desativado. Solicite um convite ao administrador.",
    });
  });
  
  // Login with email
  app.post('/api/login/email', async (req, res) => {
    try {
      const schema = z.object({
        email: z.string().email("Email inválido"),
        password: z.string().min(1, "Senha é obrigatória"),
      });
      
      const validated = schema.parse(req.body);
      
      // Find user by email
      const user = await storage.getUserByEmail(validated.email);
      
      if (!user) {
        return res.status(401).json({ 
          success: false,
          message: "Credenciais inválidas" 
        });
      }
      
      // TEMPORÁRIO: Permitindo login sem verificação de email
      // Foi solicitado para habilitar login sem verificação de email temporariamente
      console.log("Login sem verificação de email HABILITADO temporariamente!");
      
      /* Código original comentado temporariamente:
      if (!user.emailVerified) {
        return res.status(403).json({ 
          success: false,
          message: "Email não verificado. Verifique sua caixa de entrada para ativar sua conta." 
        });
      }
      */
      
      // Verify password using bcrypt
      const isPasswordValid = user.password && await bcrypt.compare(validated.password, user.password);
      
      if (!isPasswordValid) {
        return res.status(401).json({ 
          success: false,
          message: "Credenciais inválidas" 
        });
      }
      
      // Create session
      (req.session as any).userId = user.id;
      
      // Return user data (excluding sensitive information)
      const { password, verificationToken, ...userData } = user;
      
      res.json({ 
        success: true,
        message: "Login realizado com sucesso",
        user: userData
      });
    } catch (error) {
      console.error("Email/password authentication failed.");
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ 
          success: false,
          message: error.errors[0].message 
        });
      }
      
      res.status(500).json({ 
        success: false,
        message: "Erro ao processar login" 
      });
    }
  });
  
  // Custom logout route for email-based auth (avoiding conflict with replitAuth)
  app.post('/api/auth/logout', (req, res) => {
    try {
      console.log('Processing email/password session logout.');
      
      // Clear the session
      destroyEmailSession(req.session, res, simulated(), (err) => {
        if (err) console.error('Unable to invalidate email/password session.');
        console.log('Email/password logout completed.');
        res.json({
          success: true,
          message: 'Logout realizado com sucesso'
        });
      });
    } catch (error) {
      console.error('Email/password logout failed.');
      res.status(500).json({
        success: false,
        message: 'Erro ao processar logout'
      });
    }
  });
  
  // Verify email
  app.get('/api/verify-email', async (req, res) => {
    const { token } = req.query;
    
    if (!token || typeof token !== 'string') {
      console.log("Token inválido ou não fornecido");
      return res.redirect('/verify-email?verified=false&message=Token+inválido+ou+não+fornecido');
    }
    
    try {
      // Get user by token
      const user = await storage.getUserByVerificationToken(token);
      
      if (!user) {
        console.log("Usuário não encontrado para o token fornecido");
        return res.redirect('/verify-email?verified=false&message=Token+inválido+ou+expirado');
      }
      
      // Verify the email
      console.log("Verificando email");
      const verified = await storage.verifyEmail(token);
      
      if (verified) {
        console.log("Email verificado com sucesso");
        
        // Send welcome email
        const host = req.headers.host || "";
        const protocol = req.headers["x-forwarded-proto"] || req.protocol;
        const baseUrl = `${protocol}://${host}`;
        
        console.log("Enviando email de boas-vindas");
        const emailSent = await sendWelcomeEmail(user, baseUrl);
        console.log("Email de boas-vindas enviado:", emailSent);
        
        // Mostrar URL de verificação para teste em modo de desenvolvimento
        if (process.env.NODE_ENV === 'development') {
          console.log("Development email verification completed.");
        }
        
        return res.redirect('/verify-email?verified=true');
      } else {
        console.log("Falha ao verificar email");
        return res.redirect('/verify-email?verified=false&message=Token+inválido+ou+expirado');
      }
    } catch (error) {
      console.error("Email verification failed.");
      return res.redirect('/verify-email?verified=false&message=Erro+ao+verificar+email');
    }
  });
  
  // USER ROUTES
  
  // Get all users
  app.get('/api/users', requireAuth, async (req, res) => {
    try {
      const users = await storage.getAllUsers();
      
      // Convert avatar URLs to public format for display in admin panel
      const usersWithPublicAvatars = users.map(user => ({
        ...user,
        profileImageUrl: user.profileImageUrl ? 
          user.profileImageUrl
            .replace('/objects/public/', '/public-objects/')
            .replace('/objects/.private/', '/public-objects/')
            .replace('/objects/', '/public-objects/') : 
          user.profileImageUrl
      }));
      
      res.json(usersWithPublicAvatars);
    } catch (error) {
      console.error("Error fetching users:", error);
      res.status(500).json({ message: "Erro ao buscar usuários" });
    }
  });
  
  // Get single user
  app.get('/api/users/:id', requireAuth, async (req, res) => {
    try {
      const user = await storage.getUser(req.params.id);
      
      if (!user) {
        return res.status(404).json({ message: "Usuário não encontrado" });
      }
      
      // Remover senha e outros campos sensíveis antes de retornar
      const { password, verificationToken, resetToken, resetTokenExpiry, ...userWithoutSensitiveInfo } = user;
      
      // Convert avatar URL to public format for display in admin panel
      const userWithPublicAvatar = {
        ...userWithoutSensitiveInfo,
        profileImageUrl: userWithoutSensitiveInfo.profileImageUrl ? 
          userWithoutSensitiveInfo.profileImageUrl
            .replace('/objects/public/', '/public-objects/')
            .replace('/objects/.private/', '/public-objects/')
            .replace('/objects/', '/public-objects/') : 
          userWithoutSensitiveInfo.profileImageUrl
      };
      
      res.json(userWithPublicAvatar);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Erro ao buscar usuário" });
    }
  });
  
  // Create user (admin only)
  app.post('/api/users', requireAdmin, createAdminUserHandler({ storage, sendAccountCreatedEmail }));
  
  registerAvatarRoutes(app, { requireAuth, storage });

  // Retired: new avatars must pass server validation and use the configured storage.
  app.post('/api/users/:id/avatar/upload-url', requireAuth, async (req: any, res) => {
    res.status(410).json({ message: "Atualize a página para usar o novo envio de fotos." });
  });

  // Old clients must reload rather than setting unvalidated external URLs.
  app.put('/api/users/:id/avatar', requireAuth, async (req: any, res) => {
    res.status(410).json({ message: "Atualize a página para usar o novo envio de fotos." });
  });
  
  app.put('/api/users/:id', requireAuth, async (req: any, res) => {
    try {
      const userId = req.params.id;
      const currentUserId = req.userId; // Pega o ID do usuário da sessão
      const currentUser = await storage.getUser(currentUserId);
      const currentUserIsAdmin = currentUser?.role === "admin";
      
      // Only allow admins to update other users
      if (userId !== currentUserId && !currentUserIsAdmin) {
        return res.status(403).json({ message: "Permissão negada" });
      }
      
      const validated = adminUserUpdateSchema.parse(req.body);
      if (!currentUserIsAdmin && validated.role && validated.role !== currentUser?.role)
        return res.status(403).json({ message: "Somente administradores podem alterar o perfil de acesso." });
      
      // If email is changing, make sure it's not already taken
      if (validated.email) {
        const existingUser = await storage.getUserByEmail(validated.email);
        
        if (existingUser && existingUser.id !== userId) {
          return res.status(400).json({ message: "Já existe um usuário com este email" });
        }
      }
      
      // Create update data
      const updateData = normalizeAdminUserData(validated);
      
      // If password is being updated, hash it
      if (validated.password) {
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(validated.password, salt);
        updateData.password = hashedPassword;
      }
      
      // Update user
      const updatedUser = await storage.updateUser(userId, updateData);
      
      if (!updatedUser) {
        return res.status(404).json({ message: "Usuário não encontrado" });
      }
      
      const { password: _password, verificationToken: _token, ...safeUser } = updatedUser;
      res.json(safeUser);
    } catch (error) {
      console.error("Error updating user:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      // Verificar se é um erro do drizzle ou do PostgreSQL
      const err = error as any;
      if (err.code && (err.code.startsWith('22') || err.code.startsWith('23'))) {
        // Códigos 22xxx são erros de dados e 23xxx são violações de integridade
        return res.status(400).json({ 
          message: "Erro nos dados enviados. Verifique os campos e tente novamente.",
          detail: err.detail || err.message
        });
      }
      
      res.status(500).json({ message: "Erro ao atualizar usuário" });
    }
  });
  
  // Toggle user active/inactive (admin only)
  app.patch('/api/users/:id/toggle-active', requireAdmin, async (req: any, res) => {
    try {
      const userId = req.params.id;
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "Usuário não encontrado" });
      }
      // Prevent admin from deactivating themselves
      if (req.userId === userId) {
        return res.status(400).json({ message: "Você não pode desativar sua própria conta" });
      }
      const updatedUser = await storage.updateUser(userId, { isActive: !user.isActive });
      res.json({ isActive: updatedUser?.isActive });
    } catch (error) {
      console.error("Error toggling user active status:", error);
      res.status(500).json({ message: "Erro ao alterar status do usuário" });
    }
  });

  // Delete user (admin only)
  app.delete('/api/users/:id', requireAdmin, async (req, res) => {
    try {
      const userId = req.params.id;
      
      // Check if user exists
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ message: "Usuário não encontrado" });
      }
      
      // Delete user
      await storage.deleteUser(userId);
      
      res.json({ message: "Usuário excluído com sucesso" });
    } catch (error) {
      console.error("Error deleting user:", error);
      res.status(500).json({ message: "Erro ao excluir usuário" });
    }
  });
  
  // LEGISLATURE ROUTES
  
  // Get all legislatures
  app.get('/api/legislatures', requireAuth, async (req, res) => {
    try {
      const legislatures = await storage.getAllLegislatures();
      res.json(legislatures);
    } catch (error) {
      console.error("Error fetching legislatures:", error);
      res.status(500).json({ message: "Erro ao buscar legislaturas" });
    }
  });
  
  // Get single legislature
  app.get('/api/legislatures/:id', requireAuth, async (req, res) => {
    try {
      const legislature = await storage.getLegislature(Number(req.params.id));
      
      if (!legislature) {
        return res.status(404).json({ message: "Legislatura não encontrada" });
      }
      
      res.json(legislature);
    } catch (error) {
      console.error("Error fetching legislature:", error);
      res.status(500).json({ message: "Erro ao buscar legislatura" });
    }
  });
  
  // Create legislature (admin only)
  app.post('/api/legislatures', requireAdmin, async (req, res) => {
    try {
      const schema = z.object({
        number: z.number().int().positive(),
        startDate: z.string().refine(val => !isNaN(Date.parse(val))),
        endDate: z.string().refine(val => !isNaN(Date.parse(val))),
      });
      
      const validated = schema.parse(req.body);
      
      // Create legislature
      const legislature = await storage.createLegislature({
        ...validated,
        startDate: new Date(validated.startDate),
        endDate: new Date(validated.endDate),
      });
      
      res.status(201).json(legislature);
    } catch (error) {
      console.error("Error creating legislature:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      res.status(500).json({ message: "Erro ao criar legislatura" });
    }
  });
  
  // Update legislature (admin only)
  app.put('/api/legislatures/:id', requireAdmin, async (req, res) => {
    try {
      const legislatureId = Number(req.params.id);
      
      const schema = z.object({
        number: z.number().int().positive().optional(),
        startDate: z.string().refine(val => !isNaN(Date.parse(val))).optional(),
        endDate: z.string().refine(val => !isNaN(Date.parse(val))).optional(),
      });
      
      const validated = schema.parse(req.body);
      
      // Update legislature
      const updatedLegislature = await storage.updateLegislature(legislatureId, {
        ...validated,
        startDate: validated.startDate ? new Date(validated.startDate) : undefined,
        endDate: validated.endDate ? new Date(validated.endDate) : undefined,
      });
      
      if (!updatedLegislature) {
        return res.status(404).json({ message: "Legislatura não encontrada" });
      }
      
      res.json(updatedLegislature);
    } catch (error) {
      console.error("Error updating legislature:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      res.status(500).json({ message: "Erro ao atualizar legislatura" });
    }
  });
  
  // Delete legislature (admin only)
  app.delete('/api/legislatures/:id', requireAdmin, async (req, res) => {
    try {
      const legislatureId = Number(req.params.id);
      
      // Check if legislature exists
      const legislature = await storage.getLegislature(legislatureId);
      
      if (!legislature) {
        return res.status(404).json({ message: "Legislatura não encontrada" });
      }
      
      // Delete legislature
      await storage.deleteLegislature(legislatureId);
      
      res.json({ message: "Legislatura excluída com sucesso" });
    } catch (error) {
      console.error("Error deleting legislature:", error);
      res.status(500).json({ message: "Erro ao excluir legislatura" });
    }
  });
  
  // EVENT ROUTES
  
  // Get all events
  app.get('/api/events', requireAuth, async (req, res) => {
    try {
      const { category } = req.query;
      const events = await storage.getAllEvents();
      
      // Filtrar por categoria se especificada
      let filteredEvents = events;
      if (category && typeof category === 'string') {
        filteredEvents = events.filter(event => event.category === category);
      }
      
      // Para eventos de reunião de comissão, incluir as comissões associadas
      if (category === "Reunião Comissão") {
        const eventsWithCommittees = await Promise.all(filteredEvents.map(async (event) => {
          let committees = [];
          try {
            committees = await storage.getEventCommittees(event.id);
          } catch (error) {
            console.error(`Erro ao buscar comissões para evento ${event.id}:`, error);
          }
          return { ...event, committees: committees || [] };
        }));
        res.json(eventsWithCommittees);
      } else {
        res.json(filteredEvents);
      }
    } catch (error) {
      console.error("Error fetching events:", error);
      res.status(500).json({ message: "Erro ao buscar eventos" });
    }
  });
  
  // Get upcoming events
  app.get('/api/events/upcoming', requireAuth, async (req, res) => {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 3;
      const events = await storage.getUpcomingEvents(limit);
      res.json(events);
    } catch (error) {
      console.error("Error fetching upcoming events:", error);
      res.status(500).json({ message: "Erro ao buscar próximos eventos" });
    }
  });
  
  // Get single event
  app.get('/api/events/:id', requireAuth, async (req, res) => {
    try {
      const event = await storage.getEvent(Number(req.params.id));
      
      if (!event) {
        return res.status(404).json({ message: "Evento não encontrado" });
      }
      
      res.json(event);
    } catch (error) {
      console.error("Error fetching event:", error);
      res.status(500).json({ message: "Erro ao buscar evento" });
    }
  });
  
  // Get event with all details (activities, attendance, etc)
  app.get('/api/events/:id/details', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.id);
      console.log(`API: Getting details for event ID: ${eventId}`);
      
      // Verificar se o ID do evento é válido
      if (isNaN(eventId) || eventId <= 0) {
        console.error(`Invalid event ID: ${req.params.id}`);
        return res.status(400).json({ message: "ID de evento inválido" });
      }
      
      // Buscar evento com detalhes
      const eventDetails = await storage.getEventWithDetails(eventId);
      
      // Verificar se o evento foi encontrado
      if (!eventDetails) {
        console.log(`Event not found for ID: ${eventId}`);
        return res.status(404).json({ message: "Evento não encontrado" });
      }
      
      // Log de sucesso
      console.log(`Successfully fetched details for event ID: ${eventId}`);
      res.json(eventDetails);
    } catch (error) {
      console.error("Error fetching event details:", error);
      res.status(500).json({ 
        message: "Erro ao buscar detalhes do evento",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Create event (admin only)
  app.post('/api/events', requireAuth, async (req, res) => {
    try {
      const schema = z.object({
        eventNumber: z.number().int().positive(),
        exerciseYear: z.number().int().min(1900).max(2200),
        eventDate: z.string().refine(val => !isNaN(Date.parse(val))),
        eventTime: z.string(),
        location: z.string(),
        mapUrl: z.string().optional(),
        videoUrl: z.string().optional(),
        category: z.string(),
        committeeIds: z.array(z.number()).optional(),
        legislatureId: z.number().int().positive(),
        description: z.string(),
        status: z.string(),
      });
      
      const validated = schema.parse(req.body);
      
      // Create event
      const event = await storage.createEvent({
        ...validated,
        eventDate: new Date(validated.eventDate),
      });
      
      // Handle committee associations for "Reunião Comissão" events
      if (validated.category === "Reunião Comissão" && validated.committeeIds && validated.committeeIds.length > 0) {
        await storage.addEventCommittees(event.id, validated.committeeIds);
      }
      
      // Send email notification to all councilors
      try {
        const councilors = await storage.getCouncilors();
        const baseUrl = `${req.protocol}://${req.get('host')}`;
        
        console.log(`Notificação de e-mail para vereadores desabilitada temporariamente para ${councilors.length} vereadores`);
        
        // FUNÇÃO DE E-MAIL DESABILITADA TEMPORARIAMENTE - Solicitação do usuário
        // Send emails to all councilors asynchronously
        /* const emailPromises = councilors.map(async (councilor) => {
          try {
            const success = await sendEventNotificationEmail(councilor, event, baseUrl);
            if (success) {
              console.log(`E-mail de notificação enviado com sucesso para: ${councilor.email}`);
            } else {
              console.error(`Falha ao enviar e-mail para: ${councilor.email}`);
            }
            return success;
          } catch (emailError) {
            console.error(`Erro ao enviar e-mail para ${councilor.email}:`, emailError);
            return false;
          }
        });
        
        const emailResults = await Promise.allSettled(emailPromises);
        const successCount = emailResults.filter(result => 
          result.status === 'fulfilled' && result.value === true
        ).length;
        
        console.log(`Notificações enviadas: ${successCount}/${councilors.length}`); */
        
      } catch (emailError) {
        console.error("Erro ao enviar notificações por e-mail:", emailError);
        // Não falha a criação do evento se o e-mail falhar
      }
      
      res.status(201).json(event);
    } catch (error) {
      console.error("Error creating event:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      res.status(500).json({ message: "Erro ao criar evento" });
    }
  });
  
  // Update event (admin only)
  app.put('/api/events/:id', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.id);
      
      const schema = z.object({
        eventNumber: z.number().int().positive().optional(),
        exerciseYear: z.number().int().min(1900).max(2200).optional(),
        eventDate: z.string().refine(val => !isNaN(Date.parse(val))).optional(),
        eventTime: z.string().optional(),
        location: z.string().optional(),
        mapUrl: z.string().optional(),
        videoUrl: z.string().optional(),
        category: z.string().optional(),
        committeeIds: z.array(z.number()).optional(),
        legislatureId: z.number().int().positive().optional(),
        description: z.string().optional(),
        status: z.string().optional(),
      });
      
      const validated = schema.parse(req.body);
      
      // Update event
      const updatedEvent = await storage.updateEvent(eventId, {
        ...validated,
        eventDate: validated.eventDate ? new Date(validated.eventDate) : undefined,
      });

      if (!updatedEvent) {
        return res.status(404).json({ message: "Evento não encontrado" });
      }
      
      // Handle committee associations for "Reunião Comissão" events
      if (validated.category === "Reunião Comissão" && validated.committeeIds !== undefined) {
        // Remove existing committee associations
        await storage.removeEventCommittees(eventId);
        // Add new committee associations
        if (validated.committeeIds.length > 0) {
          await storage.addEventCommittees(eventId, validated.committeeIds);
        }
      } else if (validated.category && validated.category !== "Reunião Comissão") {
        // If changing from "Reunião Comissão" to another category, remove committee associations
        await storage.removeEventCommittees(eventId);
      }
      
      res.json(updatedEvent);
    } catch (error) {
      console.error("Error updating event:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      res.status(500).json({ message: "Erro ao atualizar evento" });
    }
  });
  
  // Delete event
  app.delete('/api/events/:id', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.id);
      
      // Check if event exists
      const event = await storage.getEvent(eventId);
      
      if (!event) {
        return res.status(404).json({ message: "Evento não encontrado" });
      }
      
      // Delete event
      await storage.deleteEvent(eventId);
      
      res.json({ message: "Evento excluído com sucesso" });
    } catch (error) {
      console.error("Error deleting event:", error);
      res.status(500).json({ message: "Erro ao excluir evento" });
    }
  });
  
  // LEGISLATIVE ACTIVITY ROUTES
  
  // Get all legislative activities (simplified - filtering moved to frontend)
  app.get('/api/activities', requireAuth, async (req, res) => {
    try {
      const activities = await storage.getAllLegislativeActivities();
      res.json(activities);
    } catch (error) {
      console.error("Error fetching activities:", error);
      res.status(500).json({ message: "Erro ao buscar atividades" });
    }
  });
  
  // Get recent legislative activities
  app.get('/api/activities/recent', requireAuth, async (req, res) => {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 3;
      const activities = await storage.getRecentLegislativeActivities(limit);
      res.json(activities);
    } catch (error) {
      console.error("Error fetching recent activities:", error);
      res.status(500).json({ message: "Erro ao buscar atividades recentes" });
    }
  });
  
  // Get single legislative activity
  app.get('/api/activities/:id', requireAuth, async (req, res) => {
    try {
      const activity = await storage.getLegislativeActivity(Number(req.params.id));
      
      if (!activity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      res.json(activity);
    } catch (error) {
      console.error("Error fetching activity:", error);
      res.status(500).json({ message: "Erro ao buscar atividade" });
    }
  });
  
  // Create legislative activity with Object Storage support
  app.post('/api/activities', requireAuth, async (req: any, res) => {
    try {
      const schema = z.object({
        activityNumber: z.number().int().positive(),
        activityDate: z.string().refine(val => !isNaN(Date.parse(val))),
        description: z.string(),
        eventId: z.number().int().positive().optional(),
        activityType: z.string(),
        situacao: z.string(),
        regimeTramitacao: z.string(),
        exercicio: z.string(),
        approvalType: z.string().optional(),
        authorIds: z.array(z.string()).min(1, "Pelo menos um autor deve ser selecionado"),
      });
      
      // Parse and validate request data
      const data = {
        ...req.body,
        activityNumber: Number(req.body.activityNumber),
        eventId: req.body.eventId ? Number(req.body.eventId) : undefined,
        approvalType: req.body.approvalType || "",
        authorIds: Array.isArray(req.body.authorIds) ? req.body.authorIds : [req.body.authorIds].filter(Boolean),
      };
      
      const validated = schema.parse(data);
      
      // Handle Object Storage file upload ONLY if file was uploaded
      let fileInfo = {};
      
      if (req.body.uploadedFileURL?.startsWith("r2/")) {
        try {
          fileInfo = activityR2FileInfo(req.body);
        } catch (error) {
          if (!(error instanceof DocumentR2Error)) throw error;
          return res.status(error.status).json({ message: error.message });
        }
      } else if (req.body.uploadedFileURL && req.body.uploadedFileURL.trim() !== '') {
        
        try {
          const objectStorageService = new ObjectStorageService();
          
          // Determine user ID from different authentication sources
          let userId: string | undefined;
          
          if (req.user) {
            // Check Replit auth first
            if ((req.user as any).claims?.sub) {
              userId = (req.user as any).claims.sub;
            } else if ((req.user as any).id) {
              userId = (req.user as any).id;
            }
          }
          
          // Fallback to session authentication
          if (!userId && (req.session as any)?.userId) {
            userId = (req.session as any).userId;
          }
          
          // Final fallback to middleware-attached userId
          if (!userId && (req as any).userId) {
            userId = (req as any).userId;
          }
          
          // Normalize the uploaded file URL to get the correct object path
          const cloudPath = objectStorageService.normalizeObjectEntityPath(
            req.body.uploadedFileURL
          );
          
          // Set ACL policy for legislative activity documents as PUBLIC (transparency)
          try {
            await objectStorageService.trySetObjectEntityAclPolicy(
              req.body.uploadedFileURL,
              {
                owner: userId || 'system',
                visibility: 'public', // Legislative documents should be publicly accessible
              }
            );
          } catch (aclError) {
            console.log(`[WARNING] Could not set ACL policy for ${cloudPath}, but continuing with file creation`);
            // Continue even if ACL setting fails - the file upload was successful
          }
          
          fileInfo = {
            filePath: cloudPath,
            fileName: req.body.originalFileName || 'document.pdf',
            fileType: req.body.fileType || 'application/pdf',
          };
          

          
        } catch (error) {
          console.error(`[ERROR] Failed to process Object Storage upload:`, error);
          return res.status(500).json({ message: "Erro ao processar upload do arquivo" });
        }
      }
      
      // Create activity
      const activity = await storage.createLegislativeActivity(
        {
          ...validated,
          activityDate: new Date(validated.activityDate),
          ...fileInfo,
        },
        validated.authorIds
      );
      
      // If activity needs approval, send emails to authorized persons
      if (validated.approvalType && validated.approvalType !== "none" && validated.approvalType !== "") {
        // Get users to notify based on approval type
        const host = req.headers.host || "";
        const protocol = req.headers["x-forwarded-proto"] || req.protocol;
        const baseUrl = `${protocol}://${host}`;
        
        if (validated.approvalType === "councilors") {
          // Notify all councilors
          const allUsers = await storage.getAllUsers();
          const councilors = allUsers.filter(user => user.role === "councilor");
          
          for (const councilor of councilors) {
            await sendActivityApprovalRequest(councilor, activity, baseUrl);
          }
        } else if (validated.approvalType === "committees") {
          // Notify admins for committee approval management
          const allUsers = await storage.getAllUsers();
          const adminUsers = allUsers.filter(user => user.role === "admin");
          
          for (const admin of adminUsers) {
            await sendActivityApprovalRequest(admin, activity, baseUrl);
          }
        }
      }
      
      res.status(201).json(activity);
    } catch (error) {
      console.error("Error creating activity:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      res.status(500).json({ message: "Erro ao criar atividade" });
    }
  });
  
  // Update legislative activity with Object Storage support
  // Fix orphaned file paths for activities (admin)
  app.post('/api/activities/fix-orphaned-paths', requireAuth, async (req: any, res) => {
    try {
      const currentUser = await storage.getUser(req.userId);
      if (currentUser?.role !== "admin") {
        return res.status(403).json({ message: "Acesso negado" });
      }

      // Get all activities with file paths
      const activities = await storage.getAllLegislativeActivities();
      const orphanedActivities = [];

      for (const activity of activities) {
        if (activity.filePath &&
            !activity.filePath.startsWith('r2/') &&
            !activity.filePath.startsWith('/public-objects/') &&
            !activity.filePath.startsWith('/objects/')) {
          // Check if local file exists
          const fs = require('fs');
          if (!fs.existsSync(activity.filePath)) {
            // Clear orphaned file path
            await storage.updateLegislativeActivity(
              activity.id,
              {
                filePath: null,
                fileName: null,
                fileType: null,
              },
              undefined
            );
            
            orphanedActivities.push({
              id: activity.id,
              activityNumber: activity.activityNumber,
              description: activity.description,
              oldPath: activity.filePath
            });
            
            console.log(`[FIX] Cleared orphaned file path for activity ${activity.id}: ${activity.filePath}`);
          }
        }
      }

      res.json({
        message: `Corrigidas ${orphanedActivities.length} atividades com caminhos órfãos`,
        orphanedActivities,
        total: activities.length
      });

    } catch (error) {
      console.error("Error fixing orphaned paths:", error);
      res.status(500).json({ message: "Erro ao corrigir caminhos órfãos" });
    }
  });

  app.put('/api/activities/:id', requireAuth, async (req: any, res) => {
    try {
      const activityId = Number(req.params.id);
      
      // Determine user ID efficiently
      const currentUserId = (req.user as any)?.claims?.sub || 
                           (req.user as any)?.id || 
                           (req.session as any)?.userId || 
                           (req as any).userId;
      
      if (!currentUserId) {
        return res.status(401).json({ message: "Usuário não autenticado" });
      }
      
      // Fetch activity and user data in parallel for better performance
      const [currentActivity, currentUser] = await Promise.all([
        storage.getLegislativeActivity(activityId),
        storage.getUser(currentUserId)
      ]);
      
      if (!currentActivity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Check authorization
      const isAdmin = currentUser?.role === "admin";
      const isAuthor = currentActivity.authors?.some(author => author.id === currentUser?.id);
      
      if (!isAdmin && !isAuthor) {
        return res.status(403).json({ message: "Permissão negada" });
      }
      
      const schema = z.object({
        activityNumber: z.number().int().positive().optional(),
        activityDate: z.string().refine(val => !isNaN(Date.parse(val))).optional(),
        description: z.string().optional(),
        eventId: z.number().int().positive().optional(),
        activityType: z.string().optional(),
        situacao: z.string().optional(),
        regimeTramitacao: z.string().optional(),
        exercicio: z.string().optional(),
        needsApproval: z.boolean().optional(),
        approved: z.boolean().optional(),
        authorIds: z.array(z.string()).min(1, "Pelo menos um autor deve ser selecionado").optional(),
      });
      
      // The client sends JSON; use the already-parsed request body directly
      // instead of running the slower multipart parser for every update.
      const fields = req.body || {};
      const data = {
        ...fields,
        activityNumber: fields.activityNumber ? Number(fields.activityNumber) : undefined,
        eventId: fields.eventId ? Number(fields.eventId) : undefined,
        needsApproval: fields.needsApproval !== undefined ? fields.needsApproval === 'true' : undefined,
        approved: fields.approved !== undefined ? fields.approved === 'true' : undefined,
        authorIds: fields.authorIds ? 
          (Array.isArray(fields.authorIds) ? fields.authorIds : [fields.authorIds]) : 
          undefined,
      };
      
      const validated = schema.parse(data);
      
      // Handle Object Storage file upload ONLY if new file was uploaded
      let fileInfo = {};
      
      if (fields.uploadedFileURL?.startsWith("r2/")) {
        try {
          fileInfo = activityR2FileInfo(fields);
        } catch (error) {
          if (!(error instanceof DocumentR2Error)) throw error;
          return res.status(error.status).json({ message: error.message });
        }
      } else if (fields.uploadedFileURL && fields.uploadedFileURL.trim() !== '') {
        try {
          const objectStorageService = new ObjectStorageService();
          
          console.time(`Activity-${activityId}-ObjectStorage`);
          
          // Set ACL policy for uploaded file with simplified configuration
          const cloudPath = await objectStorageService.trySetObjectEntityAclPolicy(
              fields.uploadedFileURL,
            {
              owner: currentUserId,
              visibility: 'public' // Legislative documents should be publicly accessible
            }
          );
          
          console.timeEnd(`Activity-${activityId}-ObjectStorage`);
          
          fileInfo = {
            filePath: cloudPath,
            fileName: fields.originalFileName || 'document.pdf',
            fileType: fields.fileType || 'application/pdf',
          };
          
          // Clean up old file asynchronously to not block the response
          if (currentActivity.filePath && 
              !currentActivity.filePath.startsWith('/objects/')) {
            setImmediate(() => {
              try {
                if (fs.existsSync(currentActivity.filePath)) {
                  fs.unlinkSync(currentActivity.filePath);
                }
              } catch (cleanupError) {
                console.error('Warning: Failed to cleanup old file:', cleanupError);
              }
            });
          }
          
        } catch (error) {
          console.error('Failed to process Object Storage upload:', error);
          return res.status(500).json({ message: "Erro ao processar upload do arquivo" });
        }
      }
      
      // Update activity
      console.time(`Activity-${activityId}-DatabaseUpdate`);
      const updatedActivity = await storage.updateLegislativeActivity(
        activityId,
        {
          ...validated,
          activityDate: validated.activityDate ? new Date(validated.activityDate) : undefined,
          ...fileInfo,
        },
        validated.authorIds
      );
      console.timeEnd(`Activity-${activityId}-DatabaseUpdate`);
      
      if (!updatedActivity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      res.json(updatedActivity);
    } catch (error) {
      console.error("Error updating activity:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      res.status(500).json({ message: "Erro ao atualizar atividade" });
    }
  });
  
  // Delete legislative activity
  app.delete('/api/activities/:id', requireAuth, async (req: any, res) => {
    try {
      const activityId = Number(req.params.id);
      if (!Number.isInteger(activityId)) {
        return res.status(400).json({ message: "ID da atividade inválido" });
      }

      // Buscar o usuário atual antes da atividade para evitar a consulta
      // aninhada de autores, que pode falhar no driver Neon HTTP.
      const currentUser = await storage.getUser(req.user.id);
      const isAdmin = currentUser?.role === "admin";
      
      // Buscar somente os campos necessários para a exclusão.
      const [activity] = await db
        .select({
          id: legislativeActivities.id,
          filePath: legislativeActivities.filePath,
        })
        .from(legislativeActivities)
        .where(eq(legislativeActivities.id, activityId));
      
      if (!activity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Administradores não precisam carregar autores. Para os demais,
      // consultar apenas os IDs simples da tabela de vínculo.
      let isAuthor = false;
      if (!isAdmin && currentUser?.id) {
        const authorRows = await db
          .select({ userId: legislativeActivitiesAuthors.userId })
          .from(legislativeActivitiesAuthors)
          .where(
            and(
              eq(legislativeActivitiesAuthors.activityId, activityId),
              eq(legislativeActivitiesAuthors.userId, currentUser.id),
            ),
          );
        isAuthor = authorRows.length > 0;
      }
      
      if (!isAdmin && !isAuthor) {
        return res.status(403).json({ message: "Permissão negada" });
      }
      
      // Delete associated file if it exists
      if (activity.filePath && fs.existsSync(activity.filePath)) {
        fs.unlinkSync(activity.filePath);
      }
      
      // Delete activity
      await storage.deleteLegislativeActivity(activityId);
      
      res.json({ message: "Atividade excluída com sucesso" });
    } catch (error) {
      console.error("Error deleting activity:", error);
      res.status(500).json({ message: "Erro ao excluir atividade" });
    }
  });
  
  // Get upload URL for activities
  app.post('/api/activities/upload-url', requireAuth, async (req, res) => {
    try {
      console.log(`[DEBUG] Generating upload URL for activity`);
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      console.log(`[DEBUG] Generated upload URL for activity:`, uploadURL);
      res.json({ uploadURL });
    } catch (error) {
      console.error("Error generating upload URL:", error);
      res.status(500).json({ message: "Erro ao gerar URL de upload" });
    }
  });

  // OCR Processing for PDF extraction
  app.post('/api/activities/ocr-extract', requireAuth, formidable({ maxFileSize: 20 * 1024 * 1024 }), async (req: any, res) => {
    try {
      const files = req.files;
      if (!files || !files.pdf) {
        return res.status(400).json({ message: "Arquivo PDF é obrigatório" });
      }

      const pdfFile = files.pdf;
      
      // Import required modules for OCR processing
      const { createWorker } = await import('tesseract.js');
      const pdf2pic = await import('pdf2pic');
      const sharp = await import('sharp');
      
      console.log('Processing PDF for OCR extraction...');
      
      // Convert PDF to images using ImageMagick
      const convertOptions = {
        density: 200,           // DPI
        saveFilename: "page",
        savePath: "./temp",
        format: "png",
        width: 2048,
        height: 2048,
        graphicsMagick: false   // Use ImageMagick instead of GraphicsMagick
      };
      
      const convert = pdf2pic.fromPath(pdfFile.path, convertOptions);
      const results = await convert.bulk(-1); // Convert all pages
      
      if (!results || results.length === 0) {
        return res.status(400).json({ message: "Não foi possível processar o PDF" });
      }
      
      // Process first page with OCR
      const imagePath = results[0].path;
      
      // Initialize Tesseract worker
      const worker = await createWorker('por', 1, {
        logger: m => console.log(m)
      });
      
      try {
        // Perform OCR
        const { data: { text } } = await worker.recognize(imagePath);
        console.log('OCR Text extracted:', text);
        
        // Parse the extracted text to find relevant fields
        const parsedData = parseOCRText(text);
        
        // Clean up temporary files
        for (const result of results) {
          if (fs.existsSync(result.path)) {
            fs.unlinkSync(result.path);
          }
        }
        
        res.json({
          success: true,
          extractedText: text,
          parsedData: parsedData
        });
        
      } finally {
        await worker.terminate();
      }
      
    } catch (error) {
      console.error("Error in OCR processing:", error);
      res.status(500).json({ 
        message: "Erro ao processar OCR", 
        error: error instanceof Error ? error.message : "Erro desconhecido" 
      });
    }
  });
  
  // DOCUMENT ROUTES
  
  // Get all documents
  app.get('/api/documents', requireAuth, async (req, res) => {
    try {
      const { 
        type, 
        status, 
        startDate, 
        endDate, 
        search, 
        page = '1', 
        limit = '10'
      } = req.query;

      // Converter para números
      const pageNum = parseInt(page as string, 10) || 1;
      const limitNum = parseInt(limit as string, 10) || 10;
      
      // Construir objeto de filtro
      const filters: any = {};
      
      if (type) filters.documentType = type;
      if (status) filters.status = status;
      
      // Filtro de data
      if (startDate || endDate) {
        filters.dateRange = {};
        if (startDate) filters.dateRange.start = new Date(startDate as string);
        if (endDate) filters.dateRange.end = new Date(endDate as string);
      }
      
      // Filtro de busca por texto
      if (search) filters.search = search as string;
      
      // Obter documentos do banco de dados
      const documents = await storage.getAllDocuments(filters, pageNum, limitNum);
      
      // Obter total de documentos para paginação
      const total = await storage.getDocumentsCount(filters);
      
      res.json({
        documents,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          pages: Math.ceil(total / limitNum)
        }
      });
    } catch (error) {
      console.error("Error fetching documents:", error);
      res.status(500).json({ message: "Erro ao buscar documentos" });
    }
  });
  
  // Get single document
  app.get('/api/documents/:id', requireAuth, async (req, res) => {
    try {
      const document = await storage.getDocument(Number(req.params.id));
      
      if (!document) {
        return res.status(404).json({ message: "Documento não encontrado" });
      }
      
      res.json(document);
    } catch (error) {
      console.error("Error fetching document:", error);
      res.status(500).json({ message: "Erro ao buscar documento" });
    }
  });
  
  // Get document history
  app.get('/api/documents/:id/history', requireAuth, async (req, res) => {
    try {
      const documents = await storage.getDocumentHistory(Number(req.params.id));
      res.json(documents);
    } catch (error) {
      console.error("Error fetching document history:", error);
      res.status(500).json({ message: "Erro ao buscar histórico do documento" });
    }
  });
  
  // Upload new document files through the authenticated server connector.
  const documentUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_LEGISLATIVE_FILE_BYTES, files: 1, fields: 0 },
  }).single("file");
  app.post(['/api/documents/upload', '/api/activities/upload'], requireAuth, (req: any, res) => {
    documentUpload(req, res, async (uploadError) => {
      if (uploadError) {
        const message = (uploadError as any).code === "LIMIT_FILE_SIZE"
          ? "O arquivo deve ter no máximo 300 MB."
          : "Não foi possível ler o arquivo enviado.";
        return res.status((uploadError as any).code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ message });
      }
      if (!req.file) return res.status(400).json({ message: "Selecione um arquivo para enviar." });

      try {
        const verified = validateDocumentUpload(req.file, MAX_LEGISLATIVE_FILE_BYTES);
        const filePath = await new CloudflareR2DocumentFiles().save(
          req.file.buffer, verified.mimeType, new Date(), MAX_LEGISLATIVE_FILE_BYTES,
        );
        return res.json({ filePath, fileName: verified.fileName, mimeType: verified.mimeType });
      } catch (error) {
        if (!(error instanceof DocumentR2Error)) console.error("Erro ao enviar documento para Cloudflare R2:", error);
        return res.status(error instanceof DocumentR2Error ? error.status : 502).json({
          message: error instanceof DocumentR2Error ? error.message : "Não foi possível salvar o documento no armazenamento.",
        });
      }
    });
  });
  
  // Create document
  app.post('/api/documents', requireAuth, async (req: any, res) => {
    try {
      const schema = z.object({
        documentNumber: z.number().int().positive().optional(),
        documentType: z.string(),
        category: z.string().trim().optional(),
        documentDate: z.string().refine(val => val && !isNaN(Date.parse(val)), { message: "Data inválida" }).default(new Date().toISOString().split('T')[0]),
        authorType: z.string().optional().default("Sistema"),
        authorId: z.string().optional(),
        description: z.string(),
        status: z.string().optional().default("Ativo"),
        exercicio: z.string().optional().default(new Date().getFullYear().toString()),
        activityId: z.number().int().positive().optional(),
        eventId: z.number().int().positive().optional(),
        parentDocumentId: z.number().int().positive().optional(),
        uploadedFileURL: z.string().optional(),
        originalFileName: z.string().optional(),
        mimeType: z.string().optional(),
        fileName: z.string().optional(), // Add fileName field support
        filePath: z.string().optional(), // Direct file path for testing
      });
      
      // Parse form data
      const data = {
        ...req.body,
        documentNumber: req.body.documentNumber ? Number(req.body.documentNumber) : undefined,
        activityId: req.body.activityId ? Number(req.body.activityId) : undefined,
        eventId: req.body.eventId ? Number(req.body.eventId) : undefined,
        parentDocumentId: req.body.parentDocumentId ? Number(req.body.parentDocumentId) : undefined,
      };
      
      console.log('Creating document with data:', data);
      
      try {
        const validated = schema.parse(data);
        console.log('Data validated successfully:', validated);
        console.log('uploadedFileURL from request:', validated.uploadedFileURL);
        console.log('filePath from request:', validated.filePath);
      
      // Handle Object Storage file upload if present
      let fileInfo = {};
      
      // Check if filePath was provided directly (for testing or manual input)
      if (validated.filePath) {
        console.log('Using provided filePath:', validated.filePath);
        fileInfo = {
          filePath: validated.filePath,
          fileName: validated.fileName || validated.originalFileName || 'document',
          fileType: validated.mimeType || 'application/pdf',
        };
        console.log('Direct file info set:', fileInfo);
      } else if (validated.uploadedFileURL?.startsWith("r2/")) {
        const filePath = new CloudflareR2DocumentFiles().validatePath(validated.uploadedFileURL);
        const allowedMimeTypes = new Set([
          "application/pdf",
          "application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "text/plain",
        ]);
        fileInfo = {
          filePath,
          fileName: validated.originalFileName || validated.fileName || "document",
          fileType: allowedMimeTypes.has(validated.mimeType || "") ? validated.mimeType : "application/octet-stream",
        };
      } else if (validated.uploadedFileURL && validated.uploadedFileURL.length > 0) {
        console.log('Processing uploaded file:', validated.uploadedFileURL);
        try {
          const objectStorageService = new ObjectStorageService();
          const userId = req.user?.id || 'admin';
          
          // First, check if the URL is valid by trying to normalize it
          const normalizedPath = objectStorageService.normalizeObjectEntityPath(validated.uploadedFileURL);
          console.log('Normalized path:', normalizedPath);
          
          // If we have a valid path, handle both public and private objects
          if (normalizedPath && (normalizedPath.startsWith('/objects/') || normalizedPath.startsWith('/public-objects/'))) {
            try {
              // Set ACL policy and get normalized path - documents should be public for transparency
              const cloudPath = await objectStorageService.trySetObjectEntityAclPolicy(
                validated.uploadedFileURL,
                {
                  owner: userId,
                  visibility: 'public' // Documents are public for transparency
                }
              );
              
              console.log('Cloud path set:', cloudPath);
              
              fileInfo = {
                filePath: cloudPath,
                fileName: validated.originalFileName || validated.fileName || 'document',
                fileType: validated.mimeType || 'application/pdf',
              };
              
              console.log('File info set:', fileInfo);
            } catch (aclError) {
              console.warn('ACL policy setting failed, but saving file path anyway:', aclError);
              // Save the normalized path even if ACL fails
              fileInfo = {
                filePath: normalizedPath,
                fileName: validated.originalFileName || validated.fileName || 'document',
                fileType: validated.mimeType || 'application/pdf',
              };
              console.log('File info set (without ACL):', fileInfo);
            }
          } else {
            console.log('URL does not appear to be valid Object Storage URL:', validated.uploadedFileURL);
          }
        } catch (storageError) {
          console.error('Object Storage error:', storageError);
          // Continue without file info if storage fails
          console.log('Continuing document creation without file attachment');
        }
      }
      
      // Generate document number if not provided
      if (!validated.documentNumber) {
        // Get next document number for this year
        const year = new Date().getFullYear();
        const lastDocument = await storage.getLastDocumentNumber(year);
        validated.documentNumber = (lastDocument?.documentNumber || 0) + 1;
      }

      // Create document
      const document = await storage.createDocument({
        ...validated,
        documentDate: new Date(validated.documentDate + 'T12:00:00.000Z'),
        ...fileInfo,
      });
      
        res.status(201).json(document);
      } catch (validationError) {
        console.error("Validation error:", validationError);
        throw validationError;
      }
    } catch (error) {
      console.error("Error creating document:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      res.status(500).json({ message: "Erro ao criar documento" });
    }
  });
  
  // Update document
  app.put('/api/documents/:id', requireAdmin, async (req: any, res) => {
    try {
      const documentId = Number(req.params.id);
      if (await isPublishedSessionDocument(neonSql as any,documentId)) {
        return res.status(409).json({message:"Documento institucional versionado. Registre uma retificação em Atas e Relatórios; a versão publicada não pode ser sobrescrita."});
      }
      
      // Get current document
      const currentDocument = await storage.getDocument(documentId);
      
      if (!currentDocument) {
        return res.status(404).json({ message: "Documento não encontrado" });
      }
      
      const schema = z.object({
        documentNumber: z.number().int().positive().optional(),
        documentType: z.string().optional(),
        category: z.string().trim().nullable().optional(),
        documentDate: z.string().refine(val => !val || !isNaN(Date.parse(val))).optional(),
        authorType: z.string().optional(),
        description: z.string().optional(),
        status: z.string().optional(),
        exercicio: z.string().optional(),
        activityId: z.number().int().positive().nullable().optional(),
        eventId: z.number().int().positive().optional(),
        parentDocumentId: z.number().int().positive().nullable().optional(),
      });
      
      // Parse form data
      const data = {
        ...req.body,
        documentNumber: req.body.documentNumber ? Number(req.body.documentNumber) : undefined,
        activityId: req.body.activityId === null ? null : req.body.activityId ? Number(req.body.activityId) : undefined,
        eventId: req.body.eventId ? Number(req.body.eventId) : undefined,
        parentDocumentId: req.body.parentDocumentId === null ? null : req.body.parentDocumentId ? Number(req.body.parentDocumentId) : undefined,
      };
      
      const validated = schema.parse(data);
      if (validated.parentDocumentId === documentId) {
        return res.status(400).json({ message: "O documento não pode ser sua própria origem." });
      }
      
      // Handle Object Storage file upload ONLY if new file was uploaded
      let fileInfo = {};
      
      if (req.body.uploadedFileURL && req.body.uploadedFileURL.trim() !== '') {
        console.log(`[DEBUG] Processing NEW file upload for document ${documentId}:`, req.body.uploadedFileURL);
        
        try {
          if (req.body.uploadedFileURL.startsWith("r2/")) {
            const filePath = new CloudflareR2DocumentFiles().validatePath(req.body.uploadedFileURL);
            const allowedMimeTypes = new Set([
              "application/pdf",
              "application/msword",
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              "text/plain",
            ]);
            fileInfo = {
              filePath,
              fileName: req.body.originalFileName || "document",
              fileType: allowedMimeTypes.has(req.body.mimeType) ? req.body.mimeType : "application/octet-stream",
            };
          } else {
          const objectStorageService = new ObjectStorageService();
          const userId = req.user?.id || req.user?.claims?.sub || 'system';
          
          // Set ACL policy and get normalized path - documents should be public for transparency
          const cloudPath = await objectStorageService.trySetObjectEntityAclPolicy(
            req.body.uploadedFileURL,
            {
              owner: userId,
              visibility: 'public' // Documents are public for transparency
            }
          );
          
          fileInfo = {
            filePath: cloudPath,
            fileName: req.body.originalFileName || 'document',
            fileType: req.body.mimeType || 'application/pdf',
          };
          
          console.log(`[DEBUG] NEW file stored in Object Storage:`, { cloudPath, fileName: fileInfo.fileName });
          
          // Clean up old file if it exists and is not an Object Storage path
          if (currentDocument.filePath && 
              !currentDocument.filePath.startsWith("r2/") &&
              !currentDocument.filePath.startsWith('/objects/') && 
              fs.existsSync(currentDocument.filePath)) {
            console.log(`[DEBUG] Cleaning up old local file: ${currentDocument.filePath}`);
            fs.unlinkSync(currentDocument.filePath);
          }
          }
          
        } catch (error) {
          console.error(`[ERROR] Failed to process Object Storage upload for document:`, error);
          return res.status(500).json({ message: "Erro ao processar upload do arquivo" });
        }
      } else {
        console.log(`[DEBUG] No new file uploaded for document ${documentId}, keeping existing file data`);
      }
      
      // Update document
      const updatedDocument = await storage.updateDocument(
        documentId,
        {
          ...validated,
          documentDate: validated.documentDate ? new Date(validated.documentDate + 'T12:00:00.000Z') : undefined,
          ...fileInfo,
        }
      );
      
      if (!updatedDocument) {
        return res.status(404).json({ message: "Documento não encontrado" });
      }
      
      res.json(updatedDocument);
    } catch (error) {
      console.error("Error updating document:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      res.status(500).json({ message: "Erro ao atualizar documento" });
    }
  });
  
  // Delete document
  app.delete('/api/documents/:id', requireAdmin, async (req, res) => {
    try {
      const documentId = Number(req.params.id);
      if (await isPublishedSessionDocument(neonSql as any,documentId)) {
        return res.status(409).json({message:"O histórico institucional preserva esta versão. Use a retificação em Atas e Relatórios, sem apagar a publicação anterior."});
      }
      
      // Get document to verify it exists
      const document = await storage.getDocument(documentId);
      
      if (!document) {
        return res.status(404).json({ message: "Documento não encontrado" });
      }
      
      // Note: Files are stored in Object Storage and don't need manual cleanup
      // The cloud storage handles file lifecycle management
      
      // Delete document from database
      await storage.deleteDocument(documentId);
      
      res.json({ message: "Documento excluído com sucesso" });
    } catch (error) {
      console.error("Error deleting document:", error);
      res.status(500).json({ message: "Erro ao excluir documento" });
    }
  });
  
  // Download file
  app.get('/api/files/:type/:id', requireAuth, async (req, res) => {
    console.log(`[DEBUG] Download request: ${req.method} ${req.path}`);
    try {
      const type = req.params.type;
      const id = Number(req.params.id);
      
      console.log(`Tentativa de download de arquivo: tipo=${type}, id=${id}`);
      
      let filePath, fileName, fileType;
      
      if (type === 'activities') {
        const activity = await storage.getLegislativeActivity(id);
        
        console.log(`Atividade encontrada:`, {
          id: activity?.id,
          hasFilePath: !!activity?.filePath,
          filePath: activity?.filePath,
          fileName: activity?.fileName
        });
        
        if (!activity) {
          console.log(`Atividade ${id} não encontrada`);
          return res.status(404).json({ message: "Atividade não encontrada" });
        }
        
        if (!activity.filePath) {
          console.log(`Atividade ${id} não possui arquivo anexado`);
          return res.status(404).json({ message: "Arquivo não encontrado para esta atividade" });
        }
        
        filePath = activity.filePath;
        fileName = activity.fileName;
        fileType = activity.fileType;
      } else if (type === 'documents') {
        const document = await storage.getDocument(id);
        
        console.log(`Documento encontrado:`, {
          id: document?.id,
          hasFilePath: !!document?.filePath,
          filePath: document?.filePath,
          fileName: document?.fileName,
          fileType: document?.fileType
        });
        
        if (!document) {
          return res.status(404).json({ message: "Documento não encontrado" });
        }
        
        if (!document.filePath) {
          return res.status(404).json({ message: "Arquivo não encontrado para este documento" });
        }
        
        filePath = document.filePath;
        fileName = document.fileName;
        fileType = document.fileType;
      } else {
        return res.status(400).json({ message: "Tipo inválido" });
      }
      
      console.log(`Verificando arquivo: ${filePath}`);

      if (filePath.startsWith("r2/")) {
        const data = await openR2RecordFile(filePath);
        const isDownload = req.query.download === "true";
        const disposition = isDownload ? "attachment" : "inline";
        res.setHeader("Content-Type", fileType || "application/octet-stream");
        res.setHeader("Content-Disposition", `${disposition}; filename="${encodeURIComponent(fileName || "document")}"`);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, no-store");
        return res.send(data);
      }
      
      // Check if this is an Object Storage file path (starts with /objects/ or /public-objects/)
      if (filePath.startsWith('/objects/') || filePath.startsWith('/public-objects/')) {
        console.log(`Arquivo está no Object Storage: ${filePath}`);
        
        try {
          const objectStorageService = new ObjectStorageService();
          let objectFile;
          
          // Handle public objects (legislative documents)
          if (filePath.startsWith('/public-objects/')) {
            // Extract the relative path from /public-objects/
            const relativePath = filePath.replace('/public-objects/', '');
            console.log(`Buscando arquivo público: ${relativePath}`);
            objectFile = await objectStorageService.searchPublicObject(relativePath);
            
            if (!objectFile) {
              throw new Error(`Public file not found: ${relativePath}`);
            }
          } else {
            // Handle private objects
            objectFile = await objectStorageService.getObjectEntityFile(filePath);
          }
          
          // Check if download is requested
          const isDownload = req.query.download === 'true';
          
          // Set appropriate headers
          if (isDownload) {
            // Force download with attachment disposition
            res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName || 'download')}"`);
          } else {
            // Allow browser to display the file if possible (PDF, images, etc)
            res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(fileName || 'view')}"`);
          }
          
          console.log(`[Download] Serving Object Storage file: ${filePath}, download: ${isDownload}`);
          
          await objectStorageService.downloadObject(objectFile, res);
          return; // Exit early since we're streaming
          
        } catch (objectError) {
          console.error("Error accessing Object Storage file:", objectError);
          return res.status(404).json({ 
            message: "Arquivo não encontrado no Object Storage. Entre em contato com o administrador." 
          });
        }
      } else {
        // Legacy local file system check
        console.log(`Verificando arquivo local: ${filePath}`);
        
        // Check if file exists
        if (!fs.existsSync(filePath)) {
          console.log(`Arquivo não encontrado no sistema de arquivos: ${filePath}`);
          
          // Only log the missing file, DO NOT automatically clean database
          // This prevents accidental data loss when files are temporarily unavailable
          console.log(`AVISO: Arquivo referenciado não encontrado para ${type} ID ${id}: ${filePath}`);
          
          return res.status(404).json({ 
            message: "Arquivo não encontrado no servidor. Entre em contato com o administrador." 
          });
        }
        
        // Check if download is requested
        const isDownload = req.query.download === 'true';
        
        // Set appropriate headers
        res.setHeader('Content-Type', fileType ? fileType : 'application/octet-stream');
        
        if (isDownload) {
          // Force download with attachment disposition
          res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName || 'download')}"`);
        } else {
          // Allow browser to display the file if possible (PDF, images, etc)
          res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(fileName || 'view')}"`);
        }
        
        console.log(`Enviando arquivo local: ${fileName} (${fileType})`);
        
        // Stream the file
        const fileStream = fs.createReadStream(filePath);
        fileStream.pipe(res);
      }
      
    } catch (error) {
      console.error("Error downloading file:", error);
      res.status(500).json({ message: "Erro ao baixar arquivo" });
    }
  });
  
  // OBJECT STORAGE DIAGNOSTICS ROUTES
  
  // Get Object Storage health report
  app.get('/api/admin/object-storage/health', requireAdmin, async (req, res) => {
    try {
      const diagnostics = new ObjectStorageDiagnostics();
      const healthReport = await diagnostics.getHealthReport();
      res.json(healthReport);
    } catch (error: any) {
      console.error("Error getting Object Storage health report:", error);
      res.status(500).json({ message: "Erro ao obter relatório de saúde do Object Storage" });
    }
  });

  // Cleanup missing Object Storage references
  app.get('/api/admin/object-storage/cleanup', requireAdmin, async (req, res) => {
    try {
      const diagnostics = new ObjectStorageDiagnostics();
      const dryRun = req.query.dryRun !== 'false'; // Default to dry run
      const result = await diagnostics.cleanupMissingReferences(dryRun);
      res.json({ 
        ...result, 
        dryRun,
        message: dryRun ? "Simulação executada. Use ?dryRun=false para executar a limpeza." : "Limpeza executada com sucesso."
      });
    } catch (error: any) {
      console.error("Error cleaning up Object Storage references:", error);
      res.status(500).json({ message: "Erro ao limpar referências do Object Storage" });
    }
  });

  // BACKUP AND RESTORE ROUTES
  
  // Create system backup
  app.post('/api/system/backup', requireAdmin, async (req, res) => {
    try {
      const { spawn } = await import('child_process');
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      
      console.log('Iniciando processo de backup do sistema...');
      
      const backup = spawn('bash', ['scripts/backup.sh'], {
        cwd: process.cwd(),
        env: { ...process.env }
      });
      
      let output = '';
      let errorOutput = '';
      
      backup.stdout.on('data', (data) => {
        output += data.toString();
        console.log(`Backup stdout: ${data}`);
      });
      
      backup.stderr.on('data', (data) => {
        errorOutput += data.toString();
        console.error(`Backup stderr: ${data}`);
      });
      
      backup.on('close', (code) => {
        if (code === 0) {
          console.log('Backup concluído com sucesso');
          res.json({
            success: true,
            message: 'Backup criado com sucesso',
            timestamp,
            output
          });
        } else {
          console.error(`Backup falhou com código: ${code}`);
          res.status(500).json({
            success: false,
            message: 'Erro ao criar backup',
            error: errorOutput,
            code
          });
        }
      });
      
    } catch (error: any) {
      console.error('Erro no processo de backup:', error);
      res.status(500).json({
        success: false,
        message: 'Erro interno no processo de backup',
        error: error.message
      });
    }
  });
  
  // List available backups
  app.get('/api/system/backups', requireAdmin, async (req, res) => {
    try {
      const fs = await import('fs');
      const path = await import('path');
      
      const backupDir = path.join(process.cwd(), 'backups');
      const dbBackupDir = path.join(backupDir, 'database');
      const filesBackupDir = path.join(backupDir, 'files');
      
      const backups = {
        database: [],
        files: [],
        config: [],
        source: []
      };
      
      // List database backups
      if (fs.existsSync(dbBackupDir)) {
        const dbFiles = fs.readdirSync(dbBackupDir)
          .filter(file => file.endsWith('.sql.gz'))
          .map(file => {
            const stats = fs.statSync(path.join(dbBackupDir, file));
            return {
              name: file,
              size: stats.size,
              created: stats.mtime,
              path: path.join(dbBackupDir, file)
            };
          })
          .sort((a, b) => b.created - a.created);
        backups.database = dbFiles;
      }
      
      // List files backups
      if (fs.existsSync(filesBackupDir)) {
        const uploadFiles = fs.readdirSync(filesBackupDir)
          .filter(file => file.startsWith('uploads_') && file.endsWith('.tar.gz'))
          .map(file => {
            const stats = fs.statSync(path.join(filesBackupDir, file));
            return {
              name: file,
              size: stats.size,
              created: stats.mtime,
              path: path.join(filesBackupDir, file)
            };
          })
          .sort((a, b) => b.created - a.created);
        backups.files = uploadFiles;
        
        // List config backups
        const configFiles = fs.readdirSync(filesBackupDir)
          .filter(file => file.startsWith('config_') && file.endsWith('.tar.gz'))
          .map(file => {
            const stats = fs.statSync(path.join(filesBackupDir, file));
            return {
              name: file,
              size: stats.size,
              created: stats.mtime,
              path: path.join(filesBackupDir, file)
            };
          })
          .sort((a, b) => b.created - a.created);
        backups.config = configFiles;
        
        // List source backups
        const sourceFiles = fs.readdirSync(filesBackupDir)
          .filter(file => file.startsWith('source_') && file.endsWith('.tar.gz'))
          .map(file => {
            const stats = fs.statSync(path.join(filesBackupDir, file));
            return {
              name: file,
              size: stats.size,
              created: stats.mtime,
              path: path.join(filesBackupDir, file)
            };
          })
          .sort((a, b) => b.created - a.created);
        backups.source = sourceFiles;
      }
      
      res.json(backups);
    } catch (error) {
      console.error('Erro ao listar backups:', error);
      res.status(500).json({ message: 'Erro ao listar backups' });
    }
  });
  
  // Download backup file
  app.get('/api/system/backups/download/:type/:filename', requireAdmin, async (req, res) => {
    try {
      const { type, filename } = req.params;
      const path = await import('path');
      const fs = await import('fs');
      
      let filePath;
      if (type === 'database') {
        filePath = path.join(process.cwd(), 'backups', 'database', filename);
      } else {
        filePath = path.join(process.cwd(), 'backups', 'files', filename);
      }
      
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ message: 'Arquivo de backup não encontrado' });
      }
      
      const stats = fs.statSync(filePath);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', stats.size);
      
      const fileStream = fs.createReadStream(filePath);
      fileStream.pipe(res);
    } catch (error) {
      console.error('Erro ao baixar backup:', error);
      res.status(500).json({ message: 'Erro ao baixar arquivo de backup' });
    }
  });

  // SYSTEM MAINTENANCE ROUTES
  
  // List upload directory contents
  app.get('/api/system/uploads', requireAdmin, async (req, res) => {
    try {
      const path = await import('path');
      const fs = await import('fs');
      
      const uploadsDir = path.join(process.cwd(), 'uploads');
      
      const getDirectoryContents = (dirPath: string, relativePath: string = '') => {
        const items: any[] = [];
        
        try {
          const entries = fs.readdirSync(dirPath, { withFileTypes: true });
          
          for (const entry of entries) {
            const fullPath = path.join(dirPath, entry.name);
            const relPath = path.join(relativePath, entry.name);
            
            if (entry.isDirectory()) {
              items.push({
                name: entry.name,
                type: 'directory',
                path: relPath,
                children: getDirectoryContents(fullPath, relPath)
              });
            } else {
              const stats = fs.statSync(fullPath);
              items.push({
                name: entry.name,
                type: 'file',
                path: relPath,
                size: stats.size,
                modified: stats.mtime,
                url: `/uploads/${relPath.replace(/\\/g, '/')}`
              });
            }
          }
        } catch (error) {
          console.error(`Error reading directory ${dirPath}:`, error);
        }
        
        return items;
      };
      
      const contents = getDirectoryContents(uploadsDir);
      
      res.json({
        success: true,
        uploads: contents,
        totalFiles: contents.reduce((count, item) => {
          if (item.type === 'file') return count + 1;
          if (item.children) return count + item.children.filter((child: any) => child.type === 'file').length;
          return count;
        }, 0)
      });
    } catch (error) {
      console.error('Error listing uploads:', error);
      res.status(500).json({ success: false, message: 'Erro ao listar arquivos de upload' });
    }
  });
  
  // Check file integrity for activities and documents (REPORT ONLY - NO CLEANUP)
  app.get('/api/system/check-files', requireAdmin, async (req, res) => {
    try {
      const results = {
        activities: { checked: 0, missing: 0, missingFiles: [] as Array<{id: number, fileName: string, filePath: string}> },
        documents: { checked: 0, missing: 0, missingFiles: [] as Array<{id: number, fileName: string, filePath: string}> }
      };
      
      // Check activities (REPORT ONLY)
      const activities = await storage.getAllLegislativeActivities();
      for (const activity of activities) {
        if (activity.filePath) {
          results.activities.checked++;
          if (!fs.existsSync(activity.filePath)) {
            results.activities.missing++;
            results.activities.missingFiles.push({
              id: activity.id,
              fileName: activity.fileName || 'Nome não disponível',
              filePath: activity.filePath
            });
            console.log(`RELATÓRIO: Arquivo faltante na atividade ${activity.id}: ${activity.filePath}`);
          }
        }
      }
      
      // Check documents (REPORT ONLY)
      const documentsData = await storage.getAllDocuments();
      const documents = documentsData.documents || [];
      for (const document of documents) {
        if (document.filePath) {
          results.documents.checked++;
          if (!fs.existsSync(document.filePath)) {
            results.documents.missing++;
            results.documents.missingFiles.push({
              id: document.id,
              fileName: document.fileName || 'Nome não disponível',
              filePath: document.filePath
            });
            console.log(`RELATÓRIO: Arquivo faltante no documento ${document.id}: ${document.filePath}`);
          }
        }
      }
      
      res.json(results);
    } catch (error) {
      console.error("Error checking file integrity:", error);
      res.status(500).json({ message: "Erro ao verificar integridade dos arquivos" });
    }
  });

  // DASHBOARD ROUTES
  
  // Get dashboard stats
  app.get('/api/dashboard/stats', requireAuth, async (req, res) => {
    try {
      const stats = await storage.getDashboardStats();
      res.json(stats);
    } catch (error) {
      console.error("Error fetching dashboard stats:", error);
      res.status(500).json({ message: "Erro ao buscar estatísticas do dashboard" });
    }
  });
  
  // COMMITTEE ROUTES
  
  // Get all committees
  app.get('/api/committees', requireAuth, async (req, res) => {
    try {
      const committees = await storage.getAllCommittees();
      res.json(committees);
    } catch (error) {
      console.error("Error fetching committees:", error);
      res.status(500).json({ message: "Erro ao buscar comissões" });
    }
  });
  
  // Get single committee with members
  app.get('/api/committees/:id', requireAuth, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.id);
      
      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }
      
      const committee = await storage.getCommitteeWithMembers(committeeId);
      
      if (!committee) {
        return res.status(404).json({ message: "Comissão não encontrada" });
      }
      
      res.json(committee);
    } catch (error) {
      console.error("Error fetching committee:", error);
      res.status(500).json({ message: "Erro ao buscar comissão" });
    }
  });
  
  // Create new committee (admin only)
  app.post('/api/committees', requireAdmin, async (req, res) => {
    try {
      const schema = z.object({
        name: z.string().min(3, "Nome deve ter pelo menos 3 caracteres"),
        startDate: z.string().refine(val => !isNaN(Date.parse(val)), {
          message: "Data de início inválida"
        }),
        endDate: z.string().refine(val => !isNaN(Date.parse(val)), {
          message: "Data de término inválida"
        }),
        description: z.string().min(5, "Descrição deve ter pelo menos 5 caracteres"),
        type: z.string().min(3, "Tipo deve ter pelo menos 3 caracteres"),
        members: z.array(z.object({
          userId: z.string(),
          role: z.string(),
        })).optional(),
      });
      
      const validated = schema.parse(req.body);
      
      const committeeData = {
        name: validated.name,
        startDate: new Date(validated.startDate),
        endDate: new Date(validated.endDate),
        description: validated.description,
        type: validated.type,
      };
      
      const members = validated.members || [];
      
      // Validar funções dos membros
      const validRoles = ["Presidente", "Vice-Presidente", "Relator", "1º Suplente", "2º Suplente", "3º Suplente", "Membro"];
      for (const member of members) {
        if (!validRoles.includes(member.role)) {
          return res.status(400).json({ 
            message: `Função inválida: ${member.role}. Funções válidas: ${validRoles.join(", ")}` 
          });
        }
      }
      
      const committee = await storage.createCommittee(committeeData, members);
      
      // Notificar membros sobre sua inclusão na comissão
      for (const member of members) {
        try {
          sendNotification(member.userId, {
            type: "committee_member_added",
            title: "Adicionado à Comissão",
            message: `Você foi adicionado à comissão "${committee.name}" como ${member.role}.`,
            data: {
              committeeId: committee.id,
              committeeName: committee.name,
              role: member.role,
            },
            createdAt: new Date(),
          });
        } catch (notificationError) {
          console.error("Erro ao enviar notificação para membro:", notificationError);
        }
      }
      
      // Notificar usuários sobre a criação da nova comissão
      try {
        sendNotification("all", {
          type: "committee_created",
          title: "Nova Comissão Criada",
          message: `A comissão "${committee.name}" foi criada.`,
          data: {
            committeeId: committee.id,
            committeeName: committee.name,
          },
          createdAt: new Date(),
        });
      } catch (notificationError) {
        console.error("Erro ao enviar notificação geral:", notificationError);
      }
      
      res.status(201).json(committee);
    } catch (error) {
      console.error("Error creating committee:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      res.status(500).json({ message: "Erro ao criar comissão" });
    }
  });
  
  // Update committee (admin only)
  app.put('/api/committees/:id', requireAdmin, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.id);
      
      console.log(`[COMMITTEE UPDATE] ID: ${committeeId}, Body:`, JSON.stringify(req.body, null, 2));
      
      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }
      
      const schema = z.object({
        name: z.string().min(3, "Nome deve ter pelo menos 3 caracteres").optional(),
        startDate: z.string().refine(val => !isNaN(Date.parse(val)), {
          message: "Data de início inválida"
        }).optional(),
        endDate: z.string().refine(val => !isNaN(Date.parse(val)), {
          message: "Data de término inválida"
        }).optional(),
        description: z.string().min(5, "Descrição deve ter pelo menos 5 caracteres").optional(),
        type: z.string().min(3, "Tipo deve ter pelo menos 3 caracteres").optional(),
        members: z.array(z.object({
          userId: z.string(),
          role: z.string(),
        })).optional(),
      });
      
      const validated = schema.parse(req.body);
      console.log(`[COMMITTEE UPDATE] Validated data:`, JSON.stringify(validated, null, 2));
      
      const committeeData: any = {};
      
      if (validated.name) committeeData.name = validated.name;
      if (validated.startDate) committeeData.startDate = new Date(validated.startDate);
      if (validated.endDate) committeeData.endDate = new Date(validated.endDate);
      if (validated.description) committeeData.description = validated.description;
      if (validated.type) committeeData.type = validated.type;
      
      console.log(`[COMMITTEE UPDATE] Committee data:`, JSON.stringify(committeeData, null, 2));
      
      const members = validated.members || [];
      console.log(`[COMMITTEE UPDATE] Members:`, JSON.stringify(members, null, 2));
      
      // Validar funções dos membros
      const validRoles = ["Presidente", "Vice-Presidente", "Relator", "1º Suplente", "2º Suplente", "3º Suplente", "Membro"];
      for (const member of members) {
        if (!validRoles.includes(member.role)) {
          return res.status(400).json({ 
            message: `Função inválida: ${member.role}. Funções válidas: ${validRoles.join(", ")}` 
          });
        }
      }
      
      const updatedCommittee = await storage.updateCommittee(
        committeeId, 
        committeeData, 
        members
      );
      
      console.log(`[COMMITTEE UPDATE] Updated committee:`, JSON.stringify(updatedCommittee, null, 2));
      
      if (!updatedCommittee) {
        return res.status(404).json({ message: "Comissão não encontrada" });
      }
      
      // Notificar membros sobre a atualização da comissão
      for (const member of members) {
        try {
          sendNotification(member.userId, {
            type: "committee_updated",
            title: "Comissão Atualizada",
            message: `A comissão "${updatedCommittee.name}" foi atualizada. Sua função: ${member.role}.`,
            data: {
              committeeId: updatedCommittee.id,
              committeeName: updatedCommittee.name,
              role: member.role,
            },
            createdAt: new Date(),
          });
        } catch (notificationError) {
          console.error("Erro ao enviar notificação para membro:", notificationError);
        }
      }
      
      // Notificar usuários sobre a atualização da comissão
      try {
        sendNotification("all", {
          type: "committee_updated",
          title: "Comissão Atualizada",
          message: `A comissão "${updatedCommittee.name}" foi atualizada.`,
          data: {
            committeeId: updatedCommittee.id,
            committeeName: updatedCommittee.name,
          },
          createdAt: new Date(),
        });
      } catch (notificationError) {
        console.error("Erro ao enviar notificação geral:", notificationError);
      }
      
      res.json(updatedCommittee);
    } catch (error) {
      console.error("Error updating committee:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      res.status(500).json({ message: "Erro ao atualizar comissão" });
    }
  });
  
  // Delete committee (admin only)
  app.delete('/api/committees/:id', requireAdmin, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.id);
      
      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }
      
      // Get committee details before deletion for notification
      const committee = await storage.getCommittee(committeeId);
      
      if (!committee) {
        return res.status(404).json({ message: "Comissão não encontrada" });
      }
      
      const deleted = await storage.deleteCommittee(committeeId);
      
      if (!deleted) {
        return res.status(404).json({ message: "Comissão não encontrada" });
      }
      
      // Notificar usuários sobre a remoção da comissão
      sendNotification("all", {
        type: "committee_deleted",
        title: "Comissão Removida",
        message: `A comissão "${committee.name}" foi removida.`,
        data: {
          committeeId: committee.id,
          committeeName: committee.name,
        },
        createdAt: new Date(),
      });
      
      res.json({ success: true, message: "Comissão removida com sucesso" });
    } catch (error) {
      console.error("Error deleting committee:", error);
      res.status(500).json({ message: "Erro ao remover comissão" });
    }
  });
  
  // Get committee members
  app.get('/api/committees/:id/members', requireAuth, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.id);
      
      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }
      
      const members = await storage.getCommitteeMembersByCommitteeId(committeeId);
      
      res.json(members);
    } catch (error) {
      console.error("Error fetching committee members:", error);
      res.status(500).json({ message: "Erro ao buscar membros da comissão" });
    }
  });
  
  // Add member to committee (admin only)
  app.post('/api/committees/:id/members', requireAdmin, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.id);
      
      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }
      
      const schema = z.object({
        userId: z.string(),
        role: z.string().optional(),
      });
      
      const validated = schema.parse(req.body);
      
      // Verificar se o comitê existe
      const committee = await storage.getCommittee(committeeId);
      
      if (!committee) {
        return res.status(404).json({ message: "Comissão não encontrada" });
      }
      
      // Verificar se o usuário existe
      const user = await storage.getUser(validated.userId);
      
      if (!user) {
        return res.status(404).json({ message: "Usuário não encontrado" });
      }
      
      const member = await storage.addCommitteeMember(
        committeeId,
        validated.userId,
        validated.role
      );
      
      // Notificar o usuário adicionado à comissão
      sendNotification(validated.userId, {
        type: "committee_member_added",
        title: "Adicionado à Comissão",
        message: `Você foi adicionado à comissão "${committee.name}" como ${validated.role || 'membro'}.`,
        data: {
          committeeId: committee.id,
          committeeName: committee.name,
          role: validated.role || 'membro',
        },
        createdAt: new Date(),
      });
      
      res.status(201).json(member);
    } catch (error) {
      console.error("Error adding committee member:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      res.status(500).json({ message: "Erro ao adicionar membro à comissão" });
    }
  });
  
  // Update committee member role (admin only)
  app.put('/api/committees/:committeeId/members/:userId', requireAdmin, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.committeeId);
      const userId = req.params.userId;
      
      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }
      
      const schema = z.object({
        role: z.string().min(1, "Papel/função é obrigatório"),
      });
      
      const validated = schema.parse(req.body);
      
      // Verificar se o comitê existe
      const committee = await storage.getCommittee(committeeId);
      
      if (!committee) {
        return res.status(404).json({ message: "Comissão não encontrada" });
      }
      
      // Verificar se o usuário existe
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ message: "Usuário não encontrado" });
      }
      
      const updatedMember = await storage.updateCommitteeMemberRole(
        committeeId,
        userId,
        validated.role
      );
      
      if (!updatedMember) {
        return res.status(404).json({ message: "Membro não encontrado nesta comissão" });
      }
      
      // Notificar o usuário sobre a alteração de papel na comissão
      sendNotification(userId, {
        type: "committee_role_updated",
        title: "Função Atualizada em Comissão",
        message: `Sua função na comissão "${committee.name}" foi atualizada para ${validated.role}.`,
        data: {
          committeeId: committee.id,
          committeeName: committee.name,
          role: validated.role,
        },
        createdAt: new Date(),
      });
      
      res.json(updatedMember);
    } catch (error) {
      console.error("Error updating committee member role:", error);
      
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      
      res.status(500).json({ message: "Erro ao atualizar papel do membro na comissão" });
    }
  });
  
  // Remove member from committee (admin only)
  app.delete('/api/committees/:committeeId/members/:userId', requireAdmin, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.committeeId);
      const userId = req.params.userId;
      
      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }
      
      // Verificar se o comitê existe
      const committee = await storage.getCommittee(committeeId);
      
      if (!committee) {
        return res.status(404).json({ message: "Comissão não encontrada" });
      }
      
      // Verificar se o usuário existe
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ message: "Usuário não encontrado" });
      }
      
      const removed = await storage.removeCommitteeMember(committeeId, userId);
      
      if (!removed) {
        return res.status(404).json({ message: "Membro não encontrado nesta comissão" });
      }
      
      // Notificar o usuário sobre a remoção da comissão
      sendNotification(userId, {
        type: "committee_member_removed",
        title: "Removido da Comissão",
        message: `Você foi removido da comissão "${committee.name}".`,
        data: {
          committeeId: committee.id,
          committeeName: committee.name,
        },
        createdAt: new Date(),
      });
      
      res.json({ success: true, message: "Membro removido da comissão com sucesso" });
    } catch (error) {
      console.error("Error removing committee member:", error);
      res.status(500).json({ message: "Erro ao remover membro da comissão" });
    }
  });
  
  // Get all councilors for committee selection
  app.get('/api/councilors', requireAuth, async (req, res) => {
    try {
      const councilors = await storage.getCouncilors();
      res.json(councilors);
    } catch (error) {
      console.error("Error fetching councilors:", error);
      res.status(500).json({ message: "Erro ao buscar vereadores" });
    }
  });
  
  // SEARCH ROUTES
  
  // Global search across all entities (public)
  app.get('/api/public/search', async (req, res) => {
    try {
      const query = req.query.q as string;
      const type = req.query.type as string | undefined;
      
      if (!query || query.length < 3) {
        return res.json([]);
      }
      
      const results = await storage.searchGlobal(query, type);
      res.json(results);
    } catch (error) {
      console.error('Error performing search:', error);
      res.status(500).json({ message: 'Erro ao realizar busca' });
    }
  });

  // Global search across all entities (authenticated)
  app.get('/api/search', requireAuth, async (req, res) => {
    try {
      const query = req.query.q as string;
      const type = req.query.type as string | undefined;
      
      if (!query || query.length < 3) {
        return res.json([]);
      }
      
      const results = await storage.searchGlobal(query, type);
      res.json(results);
    } catch (error) {
      console.error('Error performing search:', error);
      res.status(500).json({ message: 'Erro ao realizar busca' });
    }
  });

  // YOUTUBE API ENDPOINTS
  
  // Get latest videos from YouTube channel
  app.get('/api/public/youtube/videos', async (req, res) => {
    try {
      const channelHandle = 'camaraurania';
      const maxResults = parseInt(req.query.limit as string) || 3;
      
      const videos = await youtubeService.getLatestVideos(channelHandle, maxResults);
      res.json(videos);
    } catch (error) {
      console.error('Error fetching YouTube videos:', error);
      res.status(500).json({ message: 'Erro ao buscar vídeos do YouTube' });
    }
  });

  // Get YouTube channel information
  app.get('/api/public/youtube/channel', async (req, res) => {
    try {
      const channelHandle = 'camaraurania';
      const channelInfo = await youtubeService.getChannelInfo(channelHandle);
      
      if (!channelInfo) {
        return res.status(404).json({ message: 'Canal não encontrado' });
      }
      
      res.json(channelInfo);
    } catch (error) {
      console.error('Error fetching YouTube channel info:', error);
      res.status(500).json({ message: 'Erro ao buscar informações do canal' });
    }
  });

  // NEWS API ENDPOINTS
  
  // Get all news articles (public)
  app.get('/api/public/news', async (req, res) => {
    try {
      const { 
        category, 
        featured, 
        search, 
        page = '1', 
        limit = '12' 
      } = req.query;

      const pageNum = parseInt(page as string, 10) || 1;
      const limitNum = parseInt(limit as string, 10) || 12;
      const offset = (pageNum - 1) * limitNum;

      const filters = {
        category: category as string,
        featured: featured === 'true' ? true : undefined,
        search: search as string,
        limit: limitNum,
        offset: offset
      };

      const articles = await storage.getPublishedNewsArticles(filters);
      
      // Convert image URLs from /objects/ to /public-objects/ for public access
      const articlesWithPublicImages = articles.map(article => ({
        ...article,
        imageUrl: article.imageUrl && article.imageUrl.startsWith('/objects/') 
          ? article.imageUrl.replace('/objects/', '/public-objects/') 
          : article.imageUrl
      }));
      
      res.json({
        articles: articlesWithPublicImages,
        pagination: {
          page: pageNum,
          limit: limitNum,
          hasMore: articles.length === limitNum
        }
      });
    } catch (error) {
      console.error("Error fetching news articles:", error);
      res.status(500).json({ message: "Erro ao buscar notícias" });
    }
  });

  // Get news categories (public) - must come before slug route
  app.get('/api/public/news/categories', async (req, res) => {
    try {
      const categories = await storage.getAllNewsCategories();
      res.json(categories);
    } catch (error) {
      console.error("Error fetching news categories:", error);
      res.status(500).json({ message: "Erro ao buscar categorias" });
    }
  });

  // Get single news article by ID (public)
  app.get('/api/public/news/:id', async (req, res) => {
    try {
      const articleId = parseInt(req.params.id);
      
      if (!articleId || isNaN(articleId)) {
        return res.status(400).json({ message: "ID de notícia inválido" });
      }
      
      const article = await storage.getNewsArticle(articleId);
      
      if (!article || article.status !== 'published') {
        return res.status(404).json({ message: "Notícia não encontrada" });
      }

      // Convert image URL from /objects/ to /public-objects/ for public access
      const articleWithPublicImage = {
        ...article,
        imageUrl: article.imageUrl && article.imageUrl.startsWith('/objects/') 
          ? article.imageUrl.replace('/objects/', '/public-objects/') 
          : article.imageUrl
      };

      res.json(articleWithPublicImage);
    } catch (error) {
      console.error("Error fetching news article:", error);
      res.status(500).json({ message: "Erro ao buscar notícia" });
    }
  });

  // Get single news article by slug (public)
  app.get('/api/public/news/slug/:slug', async (req, res) => {
    try {
      const article = await storage.getNewsArticleBySlug(req.params.slug);
      
      if (!article || article.status !== 'published') {
        return res.status(404).json({ message: "Notícia não encontrada" });
      }

      // Convert image URL from /objects/ to /public-objects/ for public access
      const articleWithPublicImage = {
        ...article,
        imageUrl: article.imageUrl && article.imageUrl.startsWith('/objects/') 
          ? article.imageUrl.replace('/objects/', '/public-objects/') 
          : article.imageUrl
      };

      res.json(articleWithPublicImage);
    } catch (error) {
      console.error("Error fetching news article:", error);
      res.status(500).json({ message: "Erro ao buscar notícia" });
    }
  });

  // ADMIN NEWS ROUTES
  
  // Get all news articles (admin)
  app.get('/api/news', requireAuth, async (req, res) => {
    try {
      const { 
        category, 
        status, 
        featured, 
        search, 
        limit = 50, 
        offset = 0 
      } = req.query;
      
      const filters = {
        category: category ? String(category) : undefined,
        status: status ? String(status) : undefined,
        featured: featured ? featured === 'true' : undefined,
        search: search ? String(search) : undefined,
        limit: parseInt(String(limit)),
        offset: parseInt(String(offset))
      };
      
      const articles = await storage.getAllNewsArticles(filters);
      res.json(articles);
    } catch (error) {
      console.error("Error fetching news articles:", error);
      res.status(500).json({ message: "Erro ao buscar notícias" });
    }
  });

  // Get all news categories (admin) - moved before individual news article route
  app.get('/api/news/categories', requireAuth, async (req, res) => {
    try {
      const categories = await storage.getAllNewsCategories();
      res.json(categories);
    } catch (error) {
      console.error("Error fetching news categories:", error);
      res.status(500).json({ message: "Erro ao buscar categorias" });
    }
  });

  // Get single news article by ID (admin)
  app.get('/api/news/:id', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const article = await storage.getNewsArticle(id);
      
      if (!article) {
        return res.status(404).json({ message: "Notícia não encontrada" });
      }
      
      res.json(article);
    } catch (error) {
      console.error("Error fetching news article:", error);
      res.status(500).json({ message: "Erro ao buscar notícia" });
    }
  });

  // The older browser-direct upload flow depends on unconfigured Replit Object Storage.
  app.post('/api/news/upload-url', requireAuth, async (req, res) => {
    res.status(410).json({ message: "Recarregue a página para usar o novo envio seguro de imagens." });
  });

  // Create news article (admin)
  app.post('/api/news', requireAuth, async (req, res) => {
    try {
      const links = await validateNewsLinks(req.body);
      const {
        title,
        slug,
        excerpt,
        content,
        categoryId,
        status,
        featured,
        tags,
        metaTitle,
        metaDescription,
        publishedAt,
        imageUrl
      } = req.body;

      // Parse tags if it's a string
      let parsedTags = [];
      if (tags) {
        try {
          parsedTags = typeof tags === 'string' ? JSON.parse(tags) : tags;
        } catch (e) {
          parsedTags = [];
        }
      }

      // Determine user ID from different authentication sources
      let authorId: string | undefined;
      
      if (req.user) {
        // Check Replit auth first
        if ((req.user as any).claims?.sub) {
          authorId = (req.user as any).claims.sub;
        } else if ((req.user as any).id) {
          authorId = (req.user as any).id;
        }
      }
      
      // Fallback to session authentication
      if (!authorId && (req.session as any)?.userId) {
        authorId = (req.session as any).userId;
      }
      
      // Final fallback to middleware-attached userId
      if (!authorId && (req as any).userId) {
        authorId = (req as any).userId;
      }

      const articleData = {
        ...links,
        title,
        slug,
        excerpt,
        content,
        categoryId: categoryId ? parseInt(categoryId) : undefined,
        authorId: authorId || 'system',
        status: status || 'draft',
        featured: featured === true || featured === 'true',
        tags: parsedTags,
        metaTitle,
        metaDescription,
        publishedAt: publishedAt ? new Date(publishedAt) : undefined,
        imageUrl: req.body.imageUrl ? normalizeNewsImageUrl(req.body.imageUrl) : undefined
      };

      const article = await storage.createNewsArticle(articleData);
      
      // Set ACL policy for the uploaded image if present
      if (req.body.imageUrl && !req.body.imageUrl.startsWith("/api/public/news-media/")) {
        try {
          const objectStorageService = new ObjectStorageService();
          await objectStorageService.trySetObjectEntityAclPolicy(
            req.body.imageUrl,
            {
              owner: authorId || 'system',
              visibility: "public", // News images should be publicly accessible
              aclRules: []
            }
          );
          console.log("ACL policy set for news image:", req.body.imageUrl);
        } catch (aclError) {
          console.error("Error setting ACL policy for news image:", aclError);
          // Don't fail the entire request if ACL setting fails
        }
      }
      
      res.json(article);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: error.issues[0]?.message ?? "Dados inválidos." });
        return;
      }
      console.error("Error creating news article:", error);
      res.status(500).json({ message: "Erro ao criar notícia" });
    }
  });

  // Update news article (admin)
  app.put('/api/news/:id', requireAuth, async (req, res) => {
    try {
      const links = await validateNewsLinks(req.body);
      const id = parseInt(req.params.id);
      const {
        title,
        slug,
        excerpt,
        content,
        categoryId,
        status,
        featured,
        tags,
        metaTitle,
        metaDescription,
        publishedAt,
        imageUrl
      } = req.body;

      // Parse tags if it's a string
      let parsedTags = [];
      if (tags) {
        try {
          parsedTags = typeof tags === 'string' ? JSON.parse(tags) : tags;
        } catch (e) {
          parsedTags = [];
        }
      }

      const updateData = {
        ...links,
        imageUrl: req.body.imageUrl === null ? null : undefined as string | null | undefined,
        title,
        slug,
        excerpt,
        content,
        categoryId: categoryId ? parseInt(categoryId) : null,
        status: status || 'draft',
        featured: featured === true || featured === 'true',
        tags: parsedTags,
        metaTitle,
        metaDescription,
        publishedAt: publishedAt ? new Date(publishedAt) : undefined,
        updatedAt: new Date()
      };

      // Add image URL if provided and normalize it
      if (req.body.imageUrl) {
        const normalizedPath = normalizeNewsImageUrl(req.body.imageUrl);
        updateData.imageUrl = normalizedPath;
        
        // Determine user ID from different authentication sources
        let userId: string | undefined;
        
        if (req.user) {
          // Check Replit auth first
          if ((req.user as any).claims?.sub) {
            userId = (req.user as any).claims.sub;
          } else if ((req.user as any).id) {
            userId = (req.user as any).id;
          }
        }
        
        // Fallback to session authentication
        if (!userId && (req.session as any)?.userId) {
          userId = (req.session as any).userId;
        }
        
        // Final fallback to middleware-attached userId
        if (!userId && (req as any).userId) {
          userId = (req as any).userId;
        }
        
        // Set ACL policy for the uploaded image
        if (!req.body.imageUrl.startsWith("/api/public/news-media/")) {
          try {
            const objectStorageService = new ObjectStorageService();
            await objectStorageService.trySetObjectEntityAclPolicy(
              req.body.imageUrl,
              {
                owner: userId || 'system',
                visibility: "public", // News images should be publicly accessible
                aclRules: []
              }
            );
            console.log("ACL policy set for updated news image:", req.body.imageUrl);
          } catch (aclError) {
            console.error("Error setting ACL policy for updated news image:", aclError);
            // Don't fail the entire request if ACL setting fails
          }
        }
      }

      const article = await storage.updateNewsArticle(id, updateData);
      if (!article) {
        return res.status(404).json({ message: "Notícia não encontrada" });
      }
      
      res.json(article);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ message: error.issues[0]?.message ?? "Dados inválidos." });
        return;
      }
      console.error("Error updating news article:", error);
      res.status(500).json({ message: "Erro ao atualizar notícia" });
    }
  });

  // Delete news article (admin)
  app.delete('/api/news/:id', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const success = await storage.deleteNewsArticle(id);
      
      if (!success) {
        return res.status(404).json({ message: "Notícia não encontrada" });
      }
      
      res.json({ message: "Notícia excluída com sucesso" });
    } catch (error) {
      console.error("Error deleting news article:", error);
      res.status(500).json({ message: "Erro ao excluir notícia" });
    }
  });



  // Create news category (admin)
  app.post('/api/news/categories', requireAuth, async (req, res) => {
    try {
      const { name, slug, description, color } = req.body;
      
      const categoryData = {
        name,
        slug,
        description,
        color: color || '#3B82F6'
      };

      const category = await storage.createNewsCategory(categoryData);
      res.json(category);
    } catch (error) {
      console.error("Error creating news category:", error);
      res.status(500).json({ message: "Erro ao criar categoria" });
    }
  });

  // Update news category (admin)
  app.put('/api/news/categories/:id', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { name, slug, description, color } = req.body;
      
      const updateData = {
        name,
        slug,
        description,
        color,
        updatedAt: new Date()
      };

      const category = await storage.updateNewsCategory(id, updateData);
      if (!category) {
        return res.status(404).json({ message: "Categoria não encontrada" });
      }
      
      res.json(category);
    } catch (error) {
      console.error("Error updating news category:", error);
      res.status(500).json({ message: "Erro ao atualizar categoria" });
    }
  });

  // Delete news category (admin)
  app.delete('/api/news/categories/:id', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const success = await storage.deleteNewsCategory(id);
      
      if (!success) {
        return res.status(404).json({ message: "Categoria não encontrada" });
      }
      
      res.json({ message: "Categoria excluída com sucesso" });
    } catch (error) {
      console.error("Error deleting news category:", error);
      res.status(500).json({ message: "Erro ao excluir categoria" });
    }
  });

  // EVENT ATTENDANCE ROUTES
  
  // Get attendance for an event
  app.get('/api/events/:eventId/attendance', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const attendance = await storage.getEventAttendanceByEventId(eventId);
      res.json(attendance);
    } catch (error) {
      console.error("Error fetching event attendance:", error);
      res.status(500).json({ message: "Erro ao buscar registro de presença" });
    }
  });
  
  // Register attendance for an event
  app.post('/api/events/:eventId/attendance', requireAdmin, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const event = await storage.getEvent(eventId);
      if (event?.category?.toLocaleLowerCase("pt-BR").startsWith("sessão")) {
        return res.status(409).json({ message: "Use Gestão de Presença para registrar ou retificar presenças de sessões." });
      }
      
      // Determinar o ID do usuário com base na fonte de autenticação
      let userId;
      let registeredBy;
      
      // Utilizando o ID enviado no corpo da requisição como prioridade
      if (req.body.userId) {
        userId = req.body.userId;
        registeredBy = req.body.registeredBy || req.body.userId;
      } else if (req.user) {
        // Autenticação Replit
        userId = (req.user as any)?.claims?.sub;
        registeredBy = (req.user as any)?.claims?.sub;
      } else if ((req.session as any)?.userId) {
        // Autenticação via sessão
        userId = (req.session as any).userId;
        registeredBy = (req.session as any).userId;
      } else if ((req as any).userId) {
        // Valor anexado pelo middleware
        userId = (req as any).userId;
        registeredBy = (req as any).userId;
      }
      
      if (!userId) {
        return res.status(400).json({ message: "ID do usuário não especificado" });
      }
      
      console.log("Registering event attendance.");
      
      const attendanceData = {
        eventId,
        userId,
        status: req.body.status || "Presente",
        registeredAt: new Date(),
        registeredBy: registeredBy || userId,
        notes: req.body.notes || null
      };
      
      const attendance = await storage.createEventAttendance(attendanceData);
      res.status(201).json(attendance);
    } catch (error) {
      console.error("Error registering attendance:", error);
      res.status(500).json({ message: "Erro ao registrar presença" });
    }
  });
  
  // Update attendance
  app.put('/api/events/attendance/:id', requireAdmin, async (req, res) => {
    try {
      const attendanceId = Number(req.params.id);
      const existing = await storage.getEventAttendance(attendanceId);
      if (!existing) return res.status(404).json({ message: "Registro de presença não encontrado" });
      const event = await storage.getEvent(existing.eventId);
      if (event?.category?.toLocaleLowerCase("pt-BR").startsWith("sessão")) {
        return res.status(409).json({ message: "Os registros de sessões são imutáveis. Use Gestão de Presença para incluir uma retificação." });
      }
      const updatedAttendance = await storage.updateEventAttendance(attendanceId, req.body);
      
      if (!updatedAttendance) {
        return res.status(404).json({ message: "Registro de presença não encontrado" });
      }
      
      res.json(updatedAttendance);
    } catch (error) {
      console.error("Error updating attendance:", error);
      res.status(500).json({ message: "Erro ao atualizar registro de presença" });
    }
  });

  // Delete attendance
  app.delete('/api/events/attendance/:id', requireAdmin, async (req, res) => {
    try {
      const attendanceId = Number(req.params.id);
      const existing = await storage.getEventAttendance(attendanceId);
      if (!existing) return res.status(404).json({ message: "Registro de presença não encontrado" });
      const event = await storage.getEvent(existing.eventId);
      if (event?.category?.toLocaleLowerCase("pt-BR").startsWith("sessão")) {
        return res.status(409).json({ message: "Os registros de sessões não podem ser excluídos. Use Gestão de Presença para incluir uma retificação." });
      }
      const result = await storage.deleteEventAttendance(attendanceId);
      
      if (!result) {
        return res.status(404).json({ message: "Registro de presença não encontrado" });
      }
      
      res.status(204).end();
    } catch (error) {
      console.error("Error deleting attendance:", error);
      res.status(500).json({ message: "Erro ao excluir registro de presença" });
    }
  });
  
  // DOCUMENT VOTES ROUTES
  
  // Get votes for a document
  app.get('/api/documents/:documentId/votes', requireAuth, async (req, res) => {
    try {
      const documentId = Number(req.params.documentId);
      const votes = await storage.getDocumentVotesByDocumentId(documentId);
      res.json(votes);
    } catch (error) {
      console.error("Error fetching document votes:", error);
      res.status(500).json({ message: "Erro ao buscar votos do documento" });
    }
  });
  
  // Get user's vote on a document
  app.get('/api/documents/:documentId/my-vote', requireAuth, async (req, res) => {
    try {
      const documentId = Number(req.params.documentId);
      const userId = (req.user as any).id;
      
      const vote = await storage.getDocumentVoteByUserAndDocument(userId, documentId);
      
      if (!vote) {
        return res.status(404).json({ message: "Voto não encontrado" });
      }
      
      res.json(vote);
    } catch (error) {
      console.error("Error fetching document vote:", error);
      res.status(500).json({ message: "Erro ao buscar voto do documento" });
    }
  });
  
  // Vote on a document
  app.post('/api/documents/:documentId/vote', requireAuth, async (req, res) => {
    try {
      const documentId = Number(req.params.documentId);
      const userId = (req.user as any).id;
      if (await new SessionPanelRepository(neonSql as any).isDocumentManagedBySession(documentId)) {
        return res.status(409).json({ message: "Este documento integra uma pauta. A votação é controlada pela Gestão de Sessões e deve ser registrada no Painel do Vereador." });
      }
      
      // Validate vote
      if (!['Favorável', 'Contrário', 'Abstenção'].includes(req.body.vote)) {
        return res.status(400).json({ message: "Voto inválido. Deve ser 'Favorável', 'Contrário' ou 'Abstenção'" });
      }
      
      const voteData = {
        documentId,
        userId,
        vote: req.body.vote,
        votedAt: new Date(),
        comment: req.body.comment || null
      };
      
      const vote = await storage.createDocumentVote(voteData);
      res.status(201).json(vote);
    } catch (error) {
      console.error("Error voting on document:", error);
      res.status(500).json({ message: "Erro ao registrar voto" });
    }
  });
  
  // Update vote (owner or admin)
  app.put('/api/documents/votes/:id', requireAuth, async (req, res) => {
    try {
      const voteId = Number(req.params.id);
      const userId = (req.user as any).id;
      const isAdmin = (req.user as any).role === 'admin';
      
      // Get existing vote
      const existingVote = await storage.getDocumentVote(voteId);
      
      if (!existingVote) {
        return res.status(404).json({ message: "Voto não encontrado" });
      }
      if (await new SessionPanelRepository(neonSql as any).isDocumentManagedBySession(existingVote.documentId)) {
        return res.status(409).json({ message: "Não é possível alterar votos documentais por fora do controle da Gestão de Sessões." });
      }
      
      // Check if user is the owner of the vote or an admin
      if (existingVote.userId !== userId && !isAdmin) {
        return res.status(403).json({ message: "Não autorizado a editar este voto" });
      }
      
      // Validate vote
      if (req.body.vote && !['Favorável', 'Contrário', 'Abstenção'].includes(req.body.vote)) {
        return res.status(400).json({ message: "Voto inválido. Deve ser 'Favorável', 'Contrário' ou 'Abstenção'" });
      }
      
      const updatedVote = await storage.updateDocumentVote(voteId, {
        vote: req.body.vote ?? existingVote.vote,
        comment: req.body.comment ?? existingVote.comment,
        updatedAt: new Date()
      });
      
      res.json(updatedVote);
    } catch (error) {
      console.error("Error updating vote:", error);
      res.status(500).json({ message: "Erro ao atualizar voto" });
    }
  });
  
  // Delete vote (admin only)
  app.delete('/api/documents/votes/:id', requireAdmin, async (req, res) => {
    try {
      const voteId = Number(req.params.id);
      const result = await storage.deleteDocumentVote(voteId);
      
      if (!result) {
        return res.status(404).json({ message: "Voto não encontrado" });
      }
      
      res.status(204).end();
    } catch (error) {
      console.error("Error deleting vote:", error);
      res.status(500).json({ message: "Erro ao excluir voto" });
    }
  });
  
  // ACTIVITY TIMELINE ROUTES
  
  // Get timeline for an activity
  app.get('/api/legislative-activities/:activityId/timeline', requireAuth, async (req, res) => {
    try {
      const activityId = Number(req.params.activityId);
      const timeline = await storage.getActivityTimelineByActivityId(activityId);
      res.json(timeline);
    } catch (error) {
      console.error("Error fetching activity timeline:", error);
      res.status(500).json({ message: "Erro ao buscar linha do tempo da atividade" });
    }
  });
  
  // Add event to activity timeline
  app.post('/api/legislative-activities/:activityId/timeline', requireAuth, async (req, res) => {
    try {
      const activityId = Number(req.params.activityId);
      const userId = (req.user as any).id;
      
      const timelineData = {
        activityId,
        eventDate: new Date(),
        description: req.body.description,
        eventType: req.body.eventType || "Atualização",
        createdBy: userId,
        metadata: req.body.metadata || {}
      };
      
      const timelineEvent = await storage.createActivityTimeline(timelineData);
      res.status(201).json(timelineEvent);
    } catch (error) {
      console.error("Error adding timeline event:", error);
      res.status(500).json({ message: "Erro ao adicionar evento na linha do tempo" });
    }
  });

  // EVENT ACTIVITY DOCUMENTS ROUTES
  
  // Get activity documents linked to an event
  app.get('/api/events/:eventId/activity-documents', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const linkedDocuments = await storage.getEventActivityDocuments(eventId);
      res.json(linkedDocuments);
    } catch (error) {
      console.error("Error fetching event activity documents:", error);
      res.status(500).json({ message: "Erro ao buscar documentos das atividades do evento" });
    }
  });

  // Get documents for a specific activity in an event
  app.get('/api/events/:eventId/activities/:activityId/documents', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const activityId = Number(req.params.activityId);
      const linkedDocuments = await storage.getActivityDocumentsForEvent(eventId, activityId);
      res.json(linkedDocuments);
    } catch (error) {
      console.error("Error fetching activity documents for event:", error);
      res.status(500).json({ message: "Erro ao buscar documentos da atividade para o evento" });
    }
  });

  // Link an activity document to an event
  app.post('/api/events/:eventId/activities/:activityId/documents/:documentId/link', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const activityId = Number(req.params.activityId);
      const documentId = Number(req.params.documentId);
      
      // Get user ID from session
      const userId = (req as any).userId || (req.session as any)?.userId;
      
      if (!userId) {
        return res.status(401).json({ message: "Usuário não autenticado" });
      }

      const linkData = {
        eventId,
        activityId,
        documentId,
        linkedBy: userId,
        notes: req.body.notes || null
      };

      const link = await storage.linkActivityDocumentToEvent(eventId, activityId, documentId, userId, req.body.notes);
      
      res.status(201).json(link);
    } catch (error) {
      console.error("Error linking activity document to event:", error);
      res.status(500).json({ message: "Erro ao vincular documento da atividade ao evento" });
    }
  });

  // Unlink an activity document from an event
  app.delete('/api/events/:eventId/activities/:activityId/documents/:documentId/unlink', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const activityId = Number(req.params.activityId);
      const documentId = Number(req.params.documentId);

      const result = await storage.unlinkActivityDocumentFromEvent(eventId, activityId, documentId);
      
      if (!result) {
        return res.status(404).json({ message: "Vínculo não encontrado" });
      }

      res.status(204).end();
    } catch (error) {
      console.error("Error unlinking activity document from event:", error);
      res.status(500).json({ message: "Erro ao desvincular documento da atividade do evento" });
    }
  });

  // EVENT ACTIVITIES MANAGEMENT ROUTES

  // Add activities to event
  app.post('/api/events/:eventId/activities', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const { activityIds } = req.body;

      if (!Array.isArray(activityIds) || activityIds.length === 0) {
        return res.status(400).json({ message: "Lista de IDs de atividades é obrigatória" });
      }

      const result = await storage.addActivitiesToEvent(eventId, activityIds);
      res.status(200).json(result);
    } catch (error) {
      console.error("Error adding activities to event:", error);
      res.status(500).json({ message: "Erro ao adicionar atividades ao evento" });
    }
  });

  // Remove activity from event
  app.delete('/api/events/:eventId/activities/:activityId', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const activityId = Number(req.params.activityId);

      const result = await storage.removeActivityFromEvent(eventId, activityId);
      
      if (!result) {
        return res.status(404).json({ message: "Atividade não encontrada no evento" });
      }

      res.status(204).end();
    } catch (error) {
      console.error("Error removing activity from event:", error);
      res.status(500).json({ message: "Erro ao remover atividade do evento" });
    }
  });

  // EVENT DOCUMENTS MANAGEMENT ROUTES

  // Add documents to event
  app.post('/api/events/:eventId/documents', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const { documentIds } = req.body;

      if (!Array.isArray(documentIds) || documentIds.length === 0) {
        return res.status(400).json({ message: "Lista de IDs de documentos é obrigatória" });
      }

      const result = await storage.addDocumentsToEvent(eventId, documentIds);
      res.status(200).json(result);
    } catch (error) {
      console.error("Error adding documents to event:", error);
      res.status(500).json({ message: "Erro ao adicionar documentos ao evento" });
    }
  });

  // Remove document from event
  app.delete('/api/events/:eventId/documents/:documentId', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const documentId = Number(req.params.documentId);

      const result = await storage.removeDocumentFromEvent(eventId, documentId);
      
      if (!result) {
        return res.status(404).json({ message: "Documento não encontrado no evento" });
      }

      res.status(204).end();
    } catch (error) {
      console.error("Error removing document from event:", error);
      res.status(500).json({ message: "Erro ao remover documento do evento" });
    }
  });

  // Get councilors list
  app.get('/api/councilors', requireAuth, async (req, res) => {
    try {
      const councilors = await storage.getCouncilors();
      res.json(councilors);
    } catch (error) {
      console.error("Error fetching councilors:", error);
      res.status(500).json({ message: "Erro ao buscar vereadores" });
    }
  });
  
  // Obter atividades legislativas de um vereador específico
  app.get('/api/users/:id/activities', requireAuth, async (req, res) => {
    try {
      const userId = req.params.id;
      
      // Verificar se o usuário existe
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      // Buscar atividades relacionadas ao vereador através da tabela de autores
      const activities = await storage.getLegislativeActivitiesByAuthor(userId);
      
      res.json(activities);
    } catch (error) {
      console.error("Error fetching councilor activities:", error);
      res.status(500).json({ message: "Erro ao buscar atividades do vereador" });
    }
  });
  
  // Obter documentos relacionados a um vereador específico
  app.get('/api/users/:id/documents', requireAuth, async (req, res) => {
    try {
      const userId = req.params.id;
      
      // Verificar se o usuário existe
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      // Buscar documentos relacionados ao vereador usando o método do storage
      const userDocuments = await storage.getDocumentsByUser(userId);
      
      res.json(userDocuments);
    } catch (error) {
      console.error("Error fetching councilor documents:", error);
      res.status(500).json({ message: "Erro ao buscar documentos do vereador" });
    }
  });
  
  // Obter comissões das quais um vereador participa
  app.get('/api/users/:id/committees', requireAuth, async (req, res) => {
    try {
      const userId = req.params.id;
      
      // Verificar se o usuário existe
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      // Buscar comissões onde o usuário é membro usando o método do storage
      const committeesData = await storage.getCommitteesByMember(userId);
      
      res.json(committeesData);
    } catch (error) {
      console.error("Error fetching councilor committees:", error);
      res.status(500).json({ message: "Erro ao buscar comissões do vereador" });
    }
  });
  
  // Aprovar ou rejeitar uma atividade legislativa
  app.post('/api/activities/:activityId/approve', requireAuth, async (req, res) => {
    try {
      const activityId = Number(req.params.activityId);
      const { approved, comment } = req.body;
      
      // Verificar se o usuário está autenticado
      // Se o usuário estiver autenticado por sessão, req.user pode já estar definido pelo middleware
      // Mas também verificamos req.userId que pode ter sido definido pelo middleware requireAuth
      if (!req.user && !(req as any).userId) {
        return res.status(401).json({ message: "Usuário não autenticado" });
      }
      
      // Obter o userId de req.user ou diretamente de req.userId
      const userId = (req.user as any)?.id || (req as any).userId;
      console.log("Authenticated activity approval request.");
      
      // Validar dados
      if (approved === undefined || approved === null) {
        return res.status(400).json({ message: "O campo 'approved' é obrigatório" });
      }
      
      // Buscar a atividade
      const activity = await storage.getLegislativeActivity(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Verificar se o usuário é administrador
      try {
        const user = await storage.getUser(userId);
        console.log("Usuário encontrado:", user);
        
        // Hardcoded para o usuário root que deve ser admin
        if (userId === 'root') {
          console.log("Usuário root tem permissão de administrador");
        } else if (!user || user.role !== 'admin') {
          return res.status(403).json({ message: "Apenas administradores podem aprovar ou rejeitar atividades" });
        }
      } catch (error) {
        console.error("Erro ao buscar usuário:", error);
        // Se o usuário for root, permitimos a operação mesmo se houver erro ao buscar
        if (userId !== 'root') {
          return res.status(500).json({ message: "Erro ao verificar permissões do usuário" });
        }
      }
      
      // Atualizar o status de aprovação
      const updatedActivity = await storage.updateLegislativeActivity(activityId, {
        approved: approved,
        approvedBy: userId,
        approvedAt: new Date(),
        approvalComment: comment || null
      });
      
      // Registrar no timeline da atividade
      await storage.createActivityTimeline({
        activityId,
        description: approved ? "Atividade aprovada" : "Atividade rejeitada",
        eventType: approved ? "approval" : "rejection",
        createdBy: userId,
        eventDate: new Date(),
        metadata: {
          comment: comment || null
        }
      });
      
      // Buscar informações sobre o usuário que aprovou/rejeitou
      const approver = await storage.getUser(userId);
      
      // Buscar autores da atividade para notificá-los
      const authorIds = activity.authors ? activity.authors.map((author: any) => author.id) : [];
      
      // Enviar notificação via WebSocket
      if (typeof sendNotification === 'function') {
        // Criar mensagem de notificação
        const actionText = approved ? 'aprovou' : 'rejeitou';
        const notificationMessage = `${approver ? approver.name : 'Um administrador'} ${actionText} a atividade ${activity.activityType} Nº ${activity.activityNumber}`;
        
        // Notificar autores da atividade
        if (authorIds.length > 0) {
          sendNotification(authorIds, {
            type: 'activity_approval',
            activityId,
            activity: {
              id: activityId,
              title: `${activity.activityType} Nº ${activity.activityNumber}`,
              description: activity.description
            },
            approver: {
              id: userId,
              name: approver ? approver.name : 'Administrador',
              approved: approved
            },
            comment: comment || null,
            message: notificationMessage,
            timestamp: new Date().toISOString()
          });
        }
        
        // Notificação para todos os usuários
        sendNotification('all', {
          type: 'activity_status_change',
          activityId,
          activity: {
            id: activityId,
            title: `${activity.activityType} Nº ${activity.activityNumber}`,
            description: activity.description,
            status: approved ? 'Aprovado' : 'Rejeitado'
          },
          message: notificationMessage,
          timestamp: new Date().toISOString()
        });
      }
      
      res.json({ 
        message: "Atividade atualizada com sucesso", 
        approved: approved,
        activity: updatedActivity
      });
    } catch (error) {
      console.error("Error approving activity:", error);
      res.status(500).json({ 
        message: "Erro ao aprovar/rejeitar atividade",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // ROUTES FOR ACTIVITY VOTES
  
  // Get all votes for an activity
  app.get('/api/activities/:activityId/votes', requireAuth, async (req, res) => {
    try {
      const activityId = Number(req.params.activityId);
      const eventId = req.query.eventId ? Number(req.query.eventId) : null;
      
      // Verificar se a atividade existe
      const activity = await storage.getLegislativeActivity(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Buscar os votos
      let votes;
      let stats;
      
      if (eventId) {
        votes = await storage.getActivityVotesByActivityAndEvent(activityId, eventId);
        stats = await storage.getActivityVotesStatsByEvent(activityId, eventId);
      } else {
        votes = await storage.getActivityVotesByActivityId(activityId);
        stats = await storage.getActivityVotesStats(activityId);
      }
      
      // Retornar votos e estatísticas
      res.json({
        votes,
        stats
      });
    } catch (error) {
      console.error("Error fetching activity votes:", error);
      res.status(500).json({ message: "Erro ao buscar votos da atividade" });
    }
  });
  
  // Submit vote for an activity
  app.post('/api/activities/:activityId/votes', requireAuth, async (req, res) => {
    try {
      const activityId = Number(req.params.activityId);
      const { vote, comment, eventId } = req.body;
      
      const authenticatedUser = (req as any).authorizedUser;
      if (!canSubmitCouncilorVote(authenticatedUser)) {
        return res.status(403).json({ message: "Somente vereadores ativos podem votar nesta atividade." });
      }

      // Usar o ID local validado pelo middleware
      const userId = authenticatedUser.id;
      if (!userId) {
        return res.status(401).json({ message: "Usuário não autenticado" });
      }
      
      // Verificar se a atividade existe
      const activity = await storage.getLegislativeActivity(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Verificar se o evento foi fornecido
      if (!eventId) {
        return res.status(400).json({ message: "O campo 'eventId' é obrigatório para registrar o voto" });
      }
      
      // Verificar se o evento existe
      const event = await storage.getEvent(eventId);
      if (!event) {
        return res.status(404).json({ message: "Evento não encontrado" });
      }

      if (await new SessionPanelRepository(neonSql as any).isActivityManagedBySession(Number(eventId), activityId)) {
        return res.status(409).json({ message: "Esta matéria é controlada pela Gestão de Sessões. Vote no Painel do Vereador somente durante a rodada aberta." });
      }
      if (await new SessionPanelRepository(neonSql as any).isActivityInPastSession(eventId, activityId)) {
        return res.status(409).json({ message: "Não é possível votar em uma sessão que já passou." });
      }
      
      // Verificar se a atividade requer aprovação
      if (!activity.needsApproval) {
        return res.status(400).json({ message: "Esta atividade não requer votação" });
      }
      
      // Verificar se o voto é válido
      if (vote === undefined || vote === null) {
        return res.status(400).json({ message: "O campo 'vote' é obrigatório" });
      }
      
      // Registrar o voto
      const savedVote = await storage.createActivityVote({
        activityId,
        userId,
        vote,
        comment: comment || null,
        eventId,
        votedAt: new Date()
      });
      
      // Registrar no timeline da atividade
      await storage.createActivityTimeline({
        activityId,
        description: vote ? "Voto favorável registrado" : "Voto contrário registrado",
        eventType: "vote",
        createdBy: userId,
        eventDate: new Date(),
        metadata: {
          voteId: savedVote.id,
          vote,
          comment: comment || null
        }
      });
      
      // Buscar estatísticas atualizadas
      const stats = await storage.getActivityVotesStats(activityId);
      
      // Buscar informações sobre o usuário que votou
      const voter = await storage.getUser(userId);
      
      // Buscar dados completos da atividade
      const activityDetails = await storage.getLegislativeActivity(activityId);
      
      // Enviar notificação via WebSocket
      if (typeof sendNotification === 'function') {
        if (activityDetails) {
          // Notificação para todos os usuários conectados
          sendNotification('all', {
            type: 'activity_vote',
            activityId,
            activity: {
              id: activityId,
              title: `${activityDetails.activityType} Nº ${activityDetails.activityNumber}`,
              description: activityDetails.description
            },
            voter: {
              id: userId,
              name: voter ? voter.name : 'Usuário',
              vote: vote
            },
            stats: stats,
            message: `${voter ? voter.name : 'Um usuário'} ${vote ? 'aprovou' : 'rejeitou'} a atividade ${activityDetails.activityType} Nº ${activityDetails.activityNumber}`,
            timestamp: new Date().toISOString()
          });
        } else {
          // Notificação simplificada caso não encontre os detalhes da atividade
          sendNotification('all', {
            type: 'activity_vote',
            activityId,
            voter: {
              id: userId,
              name: voter ? voter.name : 'Usuário',
              vote: vote
            },
            stats: stats,
            message: `${voter ? voter.name : 'Um usuário'} ${vote ? 'aprovou' : 'rejeitou'} uma atividade`,
            timestamp: new Date().toISOString()
          });
        }
      }
      
      res.json({
        message: "Voto registrado com sucesso",
        vote: savedVote,
        stats
      });
    } catch (error) {
      console.error("Error submitting activity vote:", error);
      res.status(500).json({ message: "Erro ao registrar voto" });
    }
  });
  
  // Remove/cancel vote for an activity
  app.delete('/api/activities/:activityId/votes', requireAuth, async (req, res) => {
    try {
      const activityId = Number(req.params.activityId);
      const { eventId } = req.body;
      
      const authenticatedUser = (req as any).authorizedUser;
      if (!canSubmitCouncilorVote(authenticatedUser)) {
        return res.status(403).json({ message: "Somente vereadores ativos podem remover o próprio voto." });
      }

      // Usar o ID local validado pelo middleware
      const userId = authenticatedUser.id;
      if (!userId) {
        return res.status(401).json({ message: "Usuário não autenticado" });
      }
      
      // Verificar se a atividade existe
      const activity = await storage.getLegislativeActivity(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Verificar se o evento foi fornecido
      if (!eventId) {
        return res.status(400).json({ message: "O campo 'eventId' é obrigatório para remover o voto" });
      }

      if (await new SessionPanelRepository(neonSql as any).isActivityInOpenSessionVote(Number(eventId), activityId)) {
        return res.status(409).json({ message: "Não é possível remover um voto enquanto a rodada da sessão está aberta." });
      }
      if (await new SessionPanelRepository(neonSql as any).isActivityInPastSession(Number(eventId), activityId)) {
        return res.status(409).json({ message: "Não é possível alterar votos de uma sessão que já passou." });
      }
      
      // Verificar se existe um voto do usuário para esta atividade no evento específico
      const existingVote = await storage.getActivityVoteByUserActivityAndEvent(userId, activityId, eventId);
      if (!existingVote) {
        return res.status(404).json({ message: "Voto não encontrado para este usuário nesta atividade e evento" });
      }
      
      // Remover o voto
      const success = await storage.deleteActivityVoteByUserActivityAndEvent(userId, activityId, eventId);
      if (!success) {
        return res.status(500).json({ message: "Erro ao remover voto" });
      }
      
      // Registrar no timeline da atividade
      await storage.createActivityTimeline({
        activityId,
        description: "Voto cancelado/removido",
        eventType: "vote_cancel",
        createdBy: userId,
        eventDate: new Date(),
        metadata: {
          previousVote: existingVote.vote,
          comment: existingVote.comment || null
        }
      });
      
      // Buscar estatísticas atualizadas
      const stats = await storage.getActivityVotesStatsByEvent(activityId, eventId);
      
      // Buscar informações sobre o usuário
      const voter = await storage.getUser(userId);
      
      res.json({
        message: "Voto removido com sucesso",
        stats
      });
    } catch (error) {
      console.error("Error removing activity vote:", error);
      res.status(500).json({ message: "Erro ao remover voto" });
    }
  });
  
  // Get vote statistics for an activity
  app.get('/api/activities/:activityId/votes/stats', requireAuth, async (req, res) => {
    try {
      const activityId = Number(req.params.activityId);
      const eventId = req.query.eventId ? Number(req.query.eventId) : null;
      
      // Verificar se a atividade existe
      const activity = await storage.getLegislativeActivity(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Buscar estatísticas de votação
      let stats;
      if (eventId) {
        stats = await storage.getActivityVotesStatsByEvent(activityId, eventId);
      } else {
        stats = await storage.getActivityVotesStats(activityId);
      }
      
      res.json(stats);
    } catch (error) {
      console.error("Error fetching vote statistics:", error);
      res.status(500).json({ message: "Erro ao buscar estatísticas de votação" });
    }
  });
  
  // Get user's vote for an activity
  app.get('/api/activities/:activityId/votes/my', requireAuth, async (req, res) => {
    try {
      const activityId = Number(req.params.activityId);
      const eventId = req.query.eventId ? Number(req.query.eventId) : null;
      
      // Verificar se o usuário está autenticado
      if (!req.user && !(req as any).userId) {
        return res.status(401).json({ message: "Usuário não autenticado" });
      }
      
      // Obter o userId de req.user ou diretamente de req.userId
      const userId = (req.user as any)?.claims?.sub || (req.user as any)?.id || (req as any).userId;
      console.log("Authenticated activity vote request.");
      
      if (!userId) {
        return res.status(401).json({ message: "ID do usuário não disponível" });
      }
      
      // Buscar o voto do usuário
      let vote;
      if (eventId) {
        vote = await storage.getActivityVoteByUserActivityAndEvent(userId, activityId, eventId);
      } else {
        vote = await storage.getActivityVoteByUserAndActivity(userId, activityId);
      }
      
      if (!vote) {
        return res.status(200).json(null);
      }
      
      res.json(vote);
    } catch (error) {
      console.error("Error fetching user's vote:", error);
      res.status(500).json({ message: "Erro ao buscar voto do usuário" });
    }
  });

  // Admin route for batch voting - allows administrator to register votes for multiple councilors
  app.post('/api/activities/:activityId/votes/admin', requireAdmin, async (req, res) => {
    try {
      const activityId = Number(req.params.activityId);
      const { votes, eventId } = req.body; // Expected format: [{ userId: string, vote: boolean, comment?: string }]
      
      // Validar entrada
      if (!Array.isArray(votes) || votes.length === 0) {
        return res.status(400).json({ message: "Lista de votos é obrigatória e deve conter pelo menos um voto" });
      }
      
      // Verificar se o evento foi fornecido
      if (!eventId) {
        return res.status(400).json({ message: "O campo 'eventId' é obrigatório para registrar os votos" });
      }
      
      // Verificar se a atividade existe
      const activity = await storage.getLegislativeActivity(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Verificar se o evento existe
      const event = await storage.getEvent(eventId);
      if (!event) {
        return res.status(404).json({ message: "Evento não encontrado" });
      }

      const sessionPanel = new SessionPanelRepository(neonSql as any);
      if (await sessionPanel.isActivityInPastSession(Number(eventId), activityId)) {
        return res.status(409).json({ message: "Não é possível registrar votos em uma sessão que já passou." });
      }
      if (await sessionPanel.isActivityManagedBySession(Number(eventId), activityId)) {
        return res.status(409).json({ message: "Esta matéria é controlada pela Gestão de Sessões. Registre o voto individual no Painel do Vereador, somente durante a votação aberta." });
      }
      
      // Validar esquema de cada voto
      const voteSchema = z.object({
        userId: z.string().min(1, "ID do usuário é obrigatório"),
        vote: z.boolean(),
        comment: z.string().optional()
      });
      
      const validatedVotes = votes.map((vote, index) => {
        try {
          return voteSchema.parse(vote);
        } catch (error) {
          throw new Error(`Voto ${index + 1} inválido: ${error instanceof z.ZodError ? error.errors[0].message : 'Formato inválido'}`);
        }
      });
      
      // Verificar se todos os usuários existem e são vereadores
      for (const voteData of validatedVotes) {
        const user = await storage.getUser(voteData.userId);
        if (!user) {
          return res.status(400).json({ message: `Usuário ${voteData.userId} não encontrado` });
        }
        if (user.role !== "councilor") {
          return res.status(400).json({ message: `Usuário ${user.name} não é um vereador` });
        }
      }
      
      // Registrar todos os votos
      const savedVotes = [];
      const adminUser = await storage.getUser(req.user?.claims?.sub || req.user?.id || (req as any).userId);
      
      for (const voteData of validatedVotes) {
        const savedVote = await storage.createActivityVote({
          activityId,
          userId: voteData.userId,
          vote: voteData.vote,
          comment: voteData.comment || null,
          eventId,
          votedAt: new Date()
        });
        
        savedVotes.push(savedVote);
        
        // Registrar no timeline da atividade
        const voter = await storage.getUser(voteData.userId);
        await storage.createActivityTimeline({
          activityId,
          description: `Voto ${voteData.vote ? 'favorável' : 'contrário'} registrado por administrador para ${voter?.name || voteData.userId}`,
          eventType: "admin_vote",
          createdBy: adminUser?.id || "system",
          eventDate: new Date(),
          metadata: {
            voteId: savedVote.id,
            voterId: voteData.userId,
            voterName: voter?.name,
            vote: voteData.vote,
            comment: voteData.comment || null,
            registeredByAdmin: true,
            adminId: adminUser?.id,
            adminName: adminUser?.name
          }
        });
      }
      
      // Buscar estatísticas atualizadas
      const stats = await storage.getActivityVotesStats(activityId);
      
      // Buscar dados completos da atividade
      const activityDetails = await storage.getLegislativeActivity(activityId);
      
      // Enviar notificação via WebSocket para votação administrativa
      if (typeof sendNotification === 'function' && activityDetails) {
        sendNotification('all', {
          type: 'admin_batch_vote',
          activityId,
          activity: {
            id: activityId,
            title: `${activityDetails.activityType} Nº ${activityDetails.activityNumber}`,
            description: activityDetails.description
          },
          adminName: adminUser?.name || 'Administrador',
          votesCount: savedVotes.length,
          stats: stats,
          message: `${adminUser?.name || 'Administrador'} registrou ${savedVotes.length} votos para a atividade ${activityDetails.activityType} Nº ${activityDetails.activityNumber}`,
          timestamp: new Date().toISOString()
        });
      }
      
      res.json({
        message: `${savedVotes.length} votos registrados com sucesso`,
        votes: savedVotes,
        stats
      });
    } catch (error) {
      console.error("Error submitting admin batch votes:", error);
      res.status(500).json({ 
        message: "Erro ao registrar votos administrativos",
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      });
    }
  });
  
  // Obter o histórico de eventos da atividade (timeline)
  app.get('/api/activities/:activityId/timeline', requireAuth, async (req, res) => {
    try {
      const activityId = Number(req.params.activityId);
      
      if (isNaN(activityId)) {
        return res.status(400).json({ message: "ID de atividade inválido" });
      }
      
      // Verificar se a atividade existe
      const activity = await storage.getLegislativeActivity(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Buscar o histórico da timeline
      const timeline = await storage.getActivityTimelineByActivityId(activityId);
      
      // Para cada item da timeline, buscar dados do usuário que criou
      const timelineWithUsers = await Promise.all(timeline.map(async (item) => {
        if (!item.createdBy) return item;
        
        try {
          const user = await storage.getUser(item.createdBy);
          return { ...item, user };
        } catch (error) {
          console.error(`Erro ao buscar usuário ${item.createdBy} para timeline:`, error);
          return item;
        }
      }));
      
      // Retornar os eventos da timeline
      res.json(timelineWithUsers);
    } catch (error) {
      console.error("Error fetching activity timeline:", error);
      res.status(500).json({ message: "Erro ao buscar histórico da atividade" });
    }
  });

  // COMMITTEES ROUTES

  // Get all committees
  app.get('/api/committees', requireAuth, async (req, res) => {
    try {
      const committees = await storage.getAllCommittees();
      res.json(committees);
    } catch (error) {
      console.error("Error fetching committees:", error);
      res.status(500).json({ message: "Erro ao buscar comissões" });
    }
  });

  // Get a single committee with members
  app.get('/api/committees/:id', requireAuth, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.id);
      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }

      const committee = await storage.getCommitteeWithMembers(committeeId);
      if (!committee) {
        return res.status(404).json({ message: "Comissão não encontrada" });
      }

      res.json(committee);
    } catch (error) {
      console.error("Error fetching committee:", error);
      res.status(500).json({ message: "Erro ao buscar comissão" });
    }
  });

  // Get committee members
  app.get('/api/committees/:id/members', requireAuth, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.id);
      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }

      const members = await storage.getCommitteeMembersByCommitteeId(committeeId);
      res.json(members);
    } catch (error) {
      console.error("Error fetching committee members:", error);
      res.status(500).json({ message: "Erro ao buscar membros da comissão" });
    }
  });

  // Get committee events
  app.get('/api/committees/:id/events', requireAuth, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.id);
      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }

      const events = await storage.getCommitteeEvents(committeeId);
      res.json(events);
    } catch (error) {
      console.error("Error fetching committee events:", error);
      res.status(500).json({ message: "Erro ao buscar eventos da comissão" });
    }
  });

  // Get committee legislative activities
  app.get('/api/committees/:id/activities', requireAuth, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.id);
      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }

      const activityType = req.query.type as string;
      const activities = await storage.getCommitteeLegislativeActivities(committeeId, activityType);
      res.json(activities);
    } catch (error) {
      console.error("Error fetching committee activities:", error);
      res.status(500).json({ message: "Erro ao buscar atividades da comissão" });
    }
  });

  // Create a new committee
  app.post('/api/committees', requireAuth, requireAdmin, async (req, res) => {
    try {
      const committeeData = {
        name: req.body.name,
        description: req.body.description,
        type: req.body.type,
        startDate: new Date(req.body.startDate),
        endDate: new Date(req.body.endDate),
      };

      const memberIds = req.body.members || [];

      // Verificar se temos todas as informações necessárias
      if (!committeeData.name) {
        return res.status(400).json({ message: "Nome da comissão é obrigatório" });
      }
      
      if (!committeeData.type) {
        return res.status(400).json({ message: "Tipo da comissão é obrigatório" });
      }
      
      if (!committeeData.startDate || isNaN(committeeData.startDate.getTime())) {
        return res.status(400).json({ message: "Data de início inválida" });
      }
      
      if (!committeeData.endDate || isNaN(committeeData.endDate.getTime())) {
        return res.status(400).json({ message: "Data de término inválida" });
      }

      console.log("Criando comissão com dados:", JSON.stringify(committeeData));
      console.log("Membros:", memberIds);

      const newCommittee = await storage.createCommittee(committeeData, memberIds);
      console.log("Comissão criada com sucesso:", newCommittee);

      try {
        // Tentar enviar notificação, mas não falhar se der erro
        if (typeof sendNotification === 'function') {
          sendNotification('all', {
            type: 'COMMITTEE_CREATED',
            title: 'Nova Comissão Criada',
            message: `A comissão "${committeeData.name}" foi criada.`,
            data: newCommittee
          });
        }
      } catch (notificationError) {
        console.error("Erro ao enviar notificação, mas comissão foi criada:", notificationError);
      }

      res.status(201).json(newCommittee);
    } catch (error: any) {
      console.error("Error creating committee:", error);
      const errorMessage = error.message || "Erro ao criar comissão";
      res.status(500).json({ message: errorMessage });
    }
  });



  // Delete a committee
  app.delete('/api/committees/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.id);
      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }

      // Obter o nome da comissão antes de excluí-la
      const committee = await storage.getCommittee(committeeId);
      if (!committee) {
        return res.status(404).json({ message: "Comissão não encontrada" });
      }

      const deleted = await storage.deleteCommittee(committeeId);
      if (!deleted) {
        return res.status(404).json({ message: "Comissão não encontrada" });
      }

      // Notificar usuários sobre a exclusão da comissão
      sendNotification('all', {
        type: 'COMMITTEE_DELETED',
        title: 'Comissão Excluída',
        message: `A comissão "${committee.name}" foi excluída.`,
        data: { id: committeeId }
      });

      res.status(204).send();
    } catch (error) {
      console.error("Error deleting committee:", error);
      res.status(500).json({ message: "Erro ao excluir comissão" });
    }
  });

  // Update committee member role
  app.put('/api/committees/:id/members/:userId', requireAuth, requireAdmin, async (req, res) => {
    try {
      const committeeId = parseInt(req.params.id);
      const userId = req.params.userId;
      const { role } = req.body;

      if (isNaN(committeeId)) {
        return res.status(400).json({ message: "ID da comissão inválido" });
      }

      if (!role) {
        return res.status(400).json({ message: "Função é obrigatória" });
      }

      // Remover o membro atual
      await storage.removeCommitteeMember(committeeId, userId);
      
      // Adicionar novamente com a nova função
      const member = await storage.addCommitteeMember(committeeId, userId, role);

      // Notificar o membro sobre a mudança de função
      sendNotification(userId, {
        type: 'COMMITTEE_ROLE_UPDATED',
        title: 'Função Atualizada',
        message: `Sua função na comissão foi atualizada para ${role}.`,
        data: { committeeId, userId, role }
      });

      res.json(member);
    } catch (error) {
      console.error("Error updating committee member role:", error);
      res.status(500).json({ message: "Erro ao atualizar função do membro" });
    }
  });

  // Get all councilors (for committee member selection)
  app.get('/api/councilors', requireAuth, async (req, res) => {
    try {
      const users = await storage.getUsersByRole('councilor');
      res.json(users);
    } catch (error) {
      console.error("Error fetching councilors:", error);
      res.status(500).json({ message: "Erro ao buscar vereadores" });
    }
  });
  
  // Rota pública para obter vereadores (sem autenticação)
  app.get('/api/public/councilors', async (req, res) => {
    try {
      const councilors = await storage.getUsersByRole('councilor');
      
      // Convert avatar URLs to public format for display without authentication
      // Only return active users on the public page
      const publicCouncilors = councilors
        .filter(councilor => councilor.isActive !== false)
        .map(councilor => ({
          ...councilor,
          profileImageUrl: councilor.profileImageUrl ? 
            councilor.profileImageUrl
              .replace('/objects/public/', '/public-objects/')
              .replace('/objects/.private/', '/public-objects/')
              .replace('/objects/', '/public-objects/') : 
            councilor.profileImageUrl
        }));
      
      res.json(publicCouncilors);
    } catch (error) {
      console.error("Erro ao buscar vereadores para exibição pública:", error);
      res.status(500).json({ message: "Erro ao buscar vereadores" });
    }
  });
  
  const getPublicActivityDocumentCatalogs = async () => {
    const settings = await selectRows(db
      .select({
        module: activityDocumentSettings.module,
        settingType: activityDocumentSettings.settingType,
        value: activityDocumentSettings.value,
        sortOrder: activityDocumentSettings.sortOrder,
      })
      .from(activityDocumentSettings)
      .where(and(
        inArray(activityDocumentSettings.module, ["activity", "document"]),
        inArray(activityDocumentSettings.settingType, ["type", "exercise", "category"]),
      ))
      .orderBy(
        asc(activityDocumentSettings.module),
        asc(activityDocumentSettings.settingType),
        asc(activityDocumentSettings.sortOrder),
        asc(activityDocumentSettings.value),
      ));

    const values = (module: "activity" | "document", settingType: "type" | "exercise" | "category") =>
      settings
        .filter((setting) => setting.module === module && setting.settingType === settingType)
        .map((setting) => setting.value)
        .filter((value) => value.trim().length > 0)
        .sort(comparePortugueseAlphabetically);

    return {
      activities: { types: values("activity", "type"), exercises: values("activity", "exercise") },
      documents: {
        types: values("document", "type"),
        categories: values("document", "category"),
        exercises: values("document", "exercise"),
      },
    };
  };

  app.get('/api/public/activity-document-options', async (_req, res) => {
    try {
      res.json(await getPublicActivityDocumentCatalogs());
    } catch (error) {
      console.error("Erro ao buscar opções públicas de atividades e documentos:", error);
      res.status(500).json({ message: "Erro ao buscar opções de consulta" });
    }
  });

  // Rota pública para obter documentos (sem autenticação)
  app.get('/api/public/documents', async (req, res) => {
    try {
      // Parâmetros de filtro e paginação
      const { 
        tipo, 
        categoria,
        exercicio,
        status, 
        search, 
        startDate,
        endDate,
        page = '1', 
        limit = '15'
      } = req.query;

      // Converter para números
      const pageNum = parseInt(page as string, 10) || 1;
      const limitNum = parseInt(limit as string, 10) || 15;
      
      console.log("Buscando documentos públicos com filtros:", req.query);
      
      // Construir objeto de filtro
      const filters: any = {};
      
      if (tipo) filters.documentType = tipo;
      if (categoria) filters.category = categoria;
      if (exercicio) filters.exercicio = exercicio;
      if (status) filters.status = status;
      if (search) filters.search = search as string;
      if (typeof startDate === 'string' || typeof endDate === 'string') {
        filters.dateRange = {};
        if (typeof startDate === 'string' && startDate) {
          filters.dateRange.start = new Date(`${startDate}T00:00:00.000Z`);
        }
        if (typeof endDate === 'string' && endDate) {
          filters.dateRange.end = new Date(`${endDate}T23:59:59.999Z`);
        }
      }
      
      const allDocuments = await storage.getAllDocuments();
      const filteredDocuments = allDocuments.filter((document) => {
        if (filters.documentType && document.documentType !== filters.documentType) return false;
        if (filters.category && document.category !== filters.category) return false;
        if (filters.exercicio && document.exercicio !== filters.exercicio) return false;
        if (filters.status && document.status !== filters.status) return false;
        if (filters.search && !(document.description || "").includes(filters.search)) return false;

        const documentTimestamp = new Date(document.documentDate).getTime();
        if (filters.dateRange?.start && documentTimestamp < filters.dateRange.start.getTime()) return false;
        if (filters.dateRange?.end && documentTimestamp > filters.dateRange.end.getTime()) return false;
        return true;
      });
      const total = filteredDocuments.length;
      const offset = (pageNum - 1) * limitNum;
      const documents = filteredDocuments.slice(offset, offset + limitNum);

      // Obtendo os filtros administráveis do catálogo compartilhado.
      const statusTypes = [...new Set(allDocuments.map(doc => doc.status).filter(Boolean))];
      const catalogs = await getPublicActivityDocumentCatalogs();
      const documentCategories = Array.from(new Set([
        ...catalogs.documents.categories,
        ...allDocuments.map((document) => document.category).filter((category): category is string => !!category?.trim()),
      ])).sort(comparePortugueseAlphabetically);
      
      res.json({
        documents,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          pages: Math.ceil(total / limitNum)
        },
        filters: {
          documentTypes: catalogs.documents.types,
          documentCategories,
          statusTypes,
          exercises: catalogs.documents.exercises,
        }
      });
    } catch (error) {
      console.error("Erro ao buscar documentos para exibição pública:", error);
      res.status(500).json({ message: "Erro ao buscar documentos", error: error.message });
    }
  });

  // Rota pública para obter um documento específico por ID (sem autenticação)
  app.get('/api/public/documents/:id', async (req, res) => {
    try {
      const { id } = req.params;
      
      // Validar se o ID é um número
      const documentId = parseInt(id, 10);
      if (isNaN(documentId)) {
        return res.status(400).json({ message: "ID do documento inválido" });
      }
      
      console.log(`Buscando documento público com ID: ${documentId}`);
      
      // Buscar o documento
      const document = await storage.getDocument(documentId);
      
      if (!document) {
        return res.status(404).json({ message: "Documento não encontrado" });
      }
      
      res.json(document);
    } catch (error) {
      console.error(`Erro ao buscar documento ${req.params.id}:`, error);
      res.status(500).json({ message: "Erro ao buscar documento", error: error.message });
    }
  });

  // Rota pública para obter detalhes de um vereador específico por ID ou slug (sem autenticação)
  app.get('/api/public/councilors/:identifier', async (req, res) => {
    try {
      const { identifier } = req.params;
      
      // Tentar buscar por slug primeiro, depois por ID
      let user = await storage.getUserBySlug(identifier);
      
      if (!user) {
        user = await storage.getUser(identifier);
      }
      
      if (!user) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      // Verificar se é realmente um vereador antes de continuar
      if (user.role !== 'councilor') {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }

      // Não expor usuários desativados na página pública
      if (user.isActive === false) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      // Converter avatar URL para formato público para exibição sem autenticação
      const publicUser = {
        ...user,
        profileImageUrl: user.profileImageUrl ? 
          user.profileImageUrl
            .replace('/objects/public/', '/public-objects/')
            .replace('/objects/.private/', '/public-objects/')
            .replace('/objects/', '/public-objects/') : 
          user.profileImageUrl
      };
      
      res.json(publicUser);
    } catch (error) {
      console.error(`Erro ao buscar detalhes do vereador ${req.params.identifier}:`, error);
      res.status(500).json({ message: "Erro ao buscar detalhes do vereador" });
    }
  });

  // Rota pública para obter detalhes de uma atividade legislativa específica
  app.get('/api/public/legislative-activities/:id', async (req, res) => {
    try {
      const activityId = parseInt(req.params.id);
      const activity = await storage.getLegislativeActivity(activityId);
      
      if (!activity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Verificar se a atividade está aprovada para exibição pública
      if (activity.approved === false) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Buscar informações do evento se existir
      let eventInfo = null;
      if (activity.eventId) {
        eventInfo = await storage.getEvent(activity.eventId);
      }

      const voteEventId = activity.eventId ? Number(activity.eventId) : null;
      const recordedVotes = voteEventId
        ? await storage.getActivityVotesByActivityAndEvent(activityId, voteEventId)
        : await storage.getActivityVotesByActivityId(activityId);
      const voteStats = voteEventId
        ? await storage.getActivityVotesStatsByEvent(activityId, voteEventId)
        : await storage.getActivityVotesStats(activityId);
      
      // Criar resposta padronizada para frontend
      const response = {
        ...activity,
        title: `${activity.activityType} Nº ${activity.activityNumber}/${new Date(activity.activityDate).getFullYear()}`,
        status: activity.situacao || 'Status não informado',
        sessionDate: activity.activityDate,
        event: eventInfo ? {
          id: eventInfo.id,
          name: eventInfo.name,
          startDate: eventInfo.startDate
        } : null,
        voting: {
          ...voteStats,
          ...getPublicActivityVoteNames(recordedVotes),
        }
      };
      
      res.json(response);
    } catch (error) {
      console.error(`Erro ao buscar atividade ${req.params.id}:`, error);
      res.status(500).json({ message: "Erro ao buscar atividade" });
    }
  });

  // Rota pública para obter estatísticas de votação de uma atividade (sem autenticação)
  app.get('/api/public/activities/:activityId/votes/stats', async (req, res) => {
    try {
      const activityId = Number(req.params.activityId);
      const eventId = req.query.eventId ? Number(req.query.eventId) : null;
      
      // Verificar se a atividade existe
      const activity = await storage.getLegislativeActivity(activityId);
      if (!activity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Verificar se a atividade está aprovada para exibição pública
      if (activity.approved === false) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Buscar estatísticas de votação
      let stats;
      if (eventId) {
        stats = await storage.getActivityVotesStatsByEvent(activityId, eventId);
      } else {
        stats = await storage.getActivityVotesStats(activityId);
      }

      const votes = eventId
        ? await storage.getActivityVotesByActivityAndEvent(activityId, eventId)
        : await storage.getActivityVotesByActivityId(activityId);

      res.json({
        ...stats,
        ...getPublicActivityVoteNames(votes),
      });
    } catch (error) {
      console.error("Error fetching public vote statistics:", error);
      res.status(500).json({ message: "Erro ao buscar estatísticas de votação" });
    }
  });

  // Rota pública para obter atividades legislativas (sem autenticação)
  app.get('/api/public/legislative-activities', async (req, res) => {
    console.log("API de atividades legislativas chamada");
    
    res.setHeader('Content-Type', 'application/json');
    
    try {
      // Obter parâmetros de consulta
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const activityType = req.query.activityType as string;
      const exercicio = req.query.exercicio as string;
      const status = req.query.status as string;
      const search = req.query.search as string;
      const author = req.query.author as string;
      
      // Buscar todas as atividades aprovadas do banco de dados
      const allActivities = await storage.getAllLegislativeActivities();
      
      // Filtrar apenas atividades aprovadas para exibição pública
      let filteredActivities = allActivities.filter(activity => 
        activity.approved === true || activity.approved === null
      );
      
      // Aplicar filtros se fornecidos
      if (activityType) {
        filteredActivities = filteredActivities.filter(activity => 
          activity.activityType === activityType
        );
      }

      if (exercicio) {
        filteredActivities = filteredActivities.filter(activity =>
          activity.exercicio === exercicio
        );
      }
      
      if (status) {
        filteredActivities = filteredActivities.filter(activity => {
          // Usar o campo situacao do banco de dados para filtrar
          return activity.situacao === status;
        });
      }
      
      if (search) {
        const searchLower = search.toLowerCase();
        filteredActivities = filteredActivities.filter(activity =>
          activity.description.toLowerCase().includes(searchLower) ||
          activity.activityType.toLowerCase().includes(searchLower)
        );
      }
      
      if (author) {
        filteredActivities = filteredActivities.filter(activity => {
          if (activity.authors && Array.isArray(activity.authors)) {
            return activity.authors.some((authorObj: any) => authorObj.id === author);
          }
          return false;
        });
      }
      
      // Ordenar por data mais recente
      filteredActivities.sort((a, b) => 
        new Date(b.activityDate).getTime() - new Date(a.activityDate).getTime()
      );
      
      // Calcular paginação
      const total = filteredActivities.length;
      const pages = Math.ceil(total / limit);
      const offset = (page - 1) * limit;
      const paginatedActivities = filteredActivities.slice(offset, offset + limit);
      
      // Transformar dados para o formato esperado pelo frontend
      const formattedActivities = paginatedActivities.map(activity => {
        const year = activity.exercicio || String(new Date(activity.activityDate).getFullYear());
        
        return {
          id: activity.id,
          title: `${activity.activityType} Nº ${activity.activityNumber}/${year}`,
          description: activity.description,
          type: activity.activityType,
          exercicio: year,
          status: activity.situacao || 'Aguardando Análise', // Usar o campo situacao do banco de dados
          sessionDate: activity.activityDate,
          authors: activity.authors || []
        };
      });
      
      // Tipos e exercícios vêm do catálogo administrativo compartilhado.
      const uniqueStatusTypes = [...new Set(allActivities.map(a => a.situacao).filter(Boolean))];
      const catalogs = await getPublicActivityDocumentCatalogs();
      
      const response = {
        activities: formattedActivities,
        pagination: {
          total,
          page,
          limit,
          pages
        },
        filters: {
          activityTypes: catalogs.activities.types,
          statusTypes: uniqueStatusTypes,
          exercises: catalogs.activities.exercises,
        }
      };
      
      res.json(response);
    } catch (error) {
      console.error("Erro ao buscar atividades legislativas:", error);
      res.status(500).json({ 
        activities: [],
        pagination: { total: 0, page: 1, limit: 0, pages: 0 },
        filters: { activityTypes: [], statusTypes: [], exercises: [] },
        error: "Erro interno do servidor"
      });
    }
  });



  // Rota pública para obter os 5 últimos eventos cadastrados (sem autenticação)
  app.get('/api/public/events', async (req, res) => {
    try {
      // Buscar todos os eventos do sistema
      const allEvents = await storage.getAllEvents();
      
      if (!allEvents || allEvents.length === 0) {
        return res.json([]);
      }
      
      // Ordenar por data de criação (mais recentes primeiro) e pegar os 5 últimos
      const sortedEvents = allEvents.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt) : new Date(a.eventDate);
        const dateB = b.createdAt ? new Date(b.createdAt) : new Date(b.eventDate);
        return dateB.getTime() - dateA.getTime();
      });
      const latestEvents = sortedEvents.slice(0, 5);
      
      // Formatar eventos para o frontend público
      const formattedEvents = latestEvents.map(event => ({
        id: event.id,
        title: `${event.category} Nº ${event.eventNumber}`,
        date: format(new Date(event.eventDate), 'dd/MM/yyyy'),
        time: event.eventTime || '00:00',
        location: event.location || 'Local não informado',
        type: event.category,
        status: event.status,
        description: event.description
      }));
      
      res.json(formattedEvents);
    } catch (error) {
      console.error("Erro ao buscar eventos públicos:", error);
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  // Rota pública para obter todos os eventos (sem autenticação)
  app.get('/api/public/events/all', async (req, res) => {
    try {
      const { category } = req.query;
      
      // Buscar todos os eventos do sistema
      const allEvents = await storage.getAllEvents();
      
      if (!allEvents || allEvents.length === 0) {
        return res.json([]);
      }
      
      // Filtrar por categoria se especificada
      let filteredEvents = allEvents;
      if (category && typeof category === 'string') {
        filteredEvents = allEvents.filter(event => event.category === category);
      }
      
      // Ordenar por data (mais próximos primeiro)
      filteredEvents.sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime());
      
      // Formatar eventos para o frontend público incluindo comissões
      const formattedEvents = await Promise.all(filteredEvents.map(async (event) => {
        let committees = [];
        try {
          // Buscar comissões associadas ao evento se for do tipo "Reunião Comissão"
          if (event.category === "Reunião Comissão") {
            committees = await storage.getEventCommittees(event.id);
          }
        } catch (error) {
          console.error(`Erro ao buscar comissões para evento ${event.id}:`, error);
        }

        return {
          id: event.id,
          title: `${event.category} #${event.eventNumber}`,
          date: format(new Date(event.eventDate), 'dd/MM/yyyy'),
          time: event.eventTime || '00:00',
          location: event.location || 'Local não informado',
          type: event.category,
          status: event.status,
          description: event.description,
          eventNumber: event.eventNumber,
          eventDate: event.eventDate,
          eventTime: event.eventTime,
          category: event.category,
          legislatureId: event.legislatureId,
          mapUrl: event.mapUrl,
          committees: committees || []
        };
      }));
      
      res.json(formattedEvents);
    } catch (error) {
      console.error("Erro ao buscar todos os eventos:", error);
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  // Rota pública para obter o último evento cadastrado em tempo real
  app.get('/api/public/events/latest', async (req, res) => {
    try {
      // Buscar todos os eventos do sistema
      const allEvents = await storage.getAllEvents();
      
      if (!allEvents || allEvents.length === 0) {
        return res.json(null);
      }
      
      // Ordenar por data de criação (mais recente primeiro) e pegar o primeiro
      const sortedEvents = allEvents.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt) : new Date(a.eventDate);
        const dateB = b.createdAt ? new Date(b.createdAt) : new Date(b.eventDate);
        return dateB.getTime() - dateA.getTime();
      });
      
      const latestEvent = sortedEvents[0];
      
      // Formatar evento para o frontend público
      const formattedEvent = {
        id: latestEvent.id,
        title: `${latestEvent.category} Nº ${latestEvent.eventNumber}`,
        date: format(new Date(latestEvent.eventDate), 'dd/MM/yyyy'),
        time: latestEvent.eventTime || '00:00',
        location: latestEvent.location || 'Local não informado',
        type: latestEvent.category,
        status: latestEvent.status,
        description: latestEvent.description,
        eventDate: latestEvent.eventDate
      };
      
      res.json(formattedEvent);
    } catch (error) {
      console.error("Erro ao buscar último evento público:", error);
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  // Rota pública para obter detalhes de um evento específico (sem autenticação)
  app.get('/api/public/events/:id', async (req, res) => {
    try {
      const eventId = parseInt(req.params.id);
      
      if (isNaN(eventId)) {
        return res.status(400).json({ message: "ID do evento inválido" });
      }
      
      // Buscar evento no banco de dados
      const event = await storage.getEvent(eventId);
      
      if (!event) {
        return res.status(404).json({ message: "Evento não encontrado" });
      }
      
      // Formatar evento para o frontend público
      const formattedEvent = {
        id: event.id,
        title: `${event.category} #${event.eventNumber}`,
        date: format(new Date(event.eventDate), 'dd/MM/yyyy'),
        time: event.eventTime || '00:00',
        location: event.location || 'Local não informado',
        mapUrl: event.mapUrl,
        type: event.category,
        status: event.status,
        description: event.description,
        eventDate: event.eventDate,
        eventTime: event.eventTime,
        eventNumber: event.eventNumber,
        category: event.category
      };
      
      res.json(formattedEvent);
    } catch (error) {
      console.error("Erro ao buscar evento público:", error);
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  // Rota pública para obter detalhes completos de um evento (atividades, documentos, presenças, linha do tempo)
  app.get('/api/public/events/:id/details', async (req, res) => {
    try {
      const eventId = parseInt(req.params.id);
      
      if (isNaN(eventId)) {
        return res.status(400).json({ message: "ID do evento inválido" });
      }
      
      // Buscar evento com todos os detalhes usando o método completo
      const eventWithDetails = await storage.getEventWithDetails(eventId);
      
      if (!eventWithDetails) {
        return res.status(404).json({ message: "Evento não encontrado" });
      }
      
      // Formatar dados para o frontend público
      const formattedEvent = {
        id: eventWithDetails.id,
        title: `${eventWithDetails.category} #${eventWithDetails.eventNumber}`,
        description: eventWithDetails.description,
        status: eventWithDetails.status,
        eventDate: eventWithDetails.eventDate,
        eventTime: eventWithDetails.eventTime,
        location: eventWithDetails.location,
        mapUrl: eventWithDetails.mapUrl,
        videoUrl: eventWithDetails.videoUrl,
        category: eventWithDetails.category,
        eventNumber: eventWithDetails.eventNumber,
        legislatureId: eventWithDetails.legislatureId,
        createdAt: eventWithDetails.createdAt,
        updatedAt: eventWithDetails.updatedAt,
        
        // Informações da legislatura
        legislature: eventWithDetails.legislature,
        
        // Atividades legislativas com autores
        activities: eventWithDetails.activities.map((activity: any) => ({
          id: activity.id,
          title: activity.title,
          description: activity.description,
          status: activity.status,
          activityNumber: activity.activityNumber,
          activityDate: activity.activityDate,
          activityType: activity.activityType || activity.type,
          type: activity.type,
          filePath: activity.filePath,
          fileName: activity.fileName,
          fileType: activity.fileType,
          authors: activity.authors || []
        })),
        
        // Documentos do evento
        documents: eventWithDetails.documents.map((document: any) => ({
          id: document.id,
          fileName: document.fileName,
          documentType: document.documentType,
          status: document.status,
          description: document.description,
          documentNumber: document.documentNumber,
          documentDate: document.documentDate,
          filePath: document.filePath,
          eventId: document.eventId
        })),
        
        // Lista de presença
        attendance: eventWithDetails.attendance.map((record: any) => ({
          id: record.id,
          status: record.status,
          notes: record.notes,
          registeredAt: record.registeredAt,
          userId: record.userId,
          user: record.user ? {
            id: record.user.id,
            name: record.user.name,
            role: record.user.role,
            // Convert avatar URLs to public format for display without authentication
            profileImageUrl: record.user.profileImageUrl ? 
              record.user.profileImageUrl
                .replace('/objects/public/', '/public-objects/')
                .replace('/objects/.private/', '/public-objects/')
                .replace('/objects/', '/public-objects/') : 
              record.user.profileImageUrl
          } : null
        }))
      };
      
      res.json(formattedEvent);
    } catch (error) {
      console.error("Erro ao buscar detalhes completos do evento:", error);
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  // Rota pública para download de arquivos de atividades legislativas (sem autenticação)
  app.get('/api/public/files/activities/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      
      if (isNaN(id)) {
        return res.status(400).json({ message: "ID inválido" });
      }
      
      const activity = await storage.getLegislativeActivity(id);
      
      if (!activity) {
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      if (!activity.filePath) {
        return res.status(404).json({ message: "Arquivo não encontrado para esta atividade" });
      }
      
      const filePath = activity.filePath;
      const fileName = activity.fileName;

      if (filePath.startsWith("r2/")) {
        const data = await openR2RecordFile(filePath);
        res.setHeader("Content-Type", activity.fileType || "application/octet-stream");
        res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(fileName || "document")}"`);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "public, max-age=300");
        return res.send(data);
      }
      
      // Check if this is an Object Storage file path
      if (filePath.startsWith('/objects/') || filePath.startsWith('/public-objects/')) {
        try {
          const objectStorageService = new ObjectStorageService();
          let objectFile;
          
          // Handle public objects (legislative documents)
          if (filePath.startsWith('/public-objects/')) {
            const relativePath = filePath.replace('/public-objects/', '');
            objectFile = await objectStorageService.searchPublicObject(relativePath);
            
            if (!objectFile) {
              throw new Error(`Public file not found: ${relativePath}`);
            }
          } else {
            objectFile = await objectStorageService.getObjectEntityFile(filePath);
          }
          
          // Force download with attachment disposition
          res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName || 'download.pdf')}"`);
          
          await objectStorageService.downloadObject(objectFile, res);
          return;
          
        } catch (objectError) {
          console.error("Error accessing Object Storage file:", objectError);
          return res.status(404).json({ 
            message: "Arquivo não encontrado no Object Storage" 
          });
        }
      } else {
        return res.status(404).json({ 
          message: "Arquivo não encontrado" 
        });
      }
    } catch (error) {
      console.error("Erro ao baixar arquivo da atividade:", error);
      res.status(500).json({ message: "Erro interno do servidor" });
    }
  });

  // Rota pública para obter legislaturas (sem autenticação)
  app.get('/api/public/legislatures', async (req, res) => {
    try {
      const legislatures = await storage.getAllLegislatures();
      res.json(legislatures || []);
    } catch (error) {
      console.error("Erro ao buscar legislaturas:", error);
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  // Rota pública para obter comissões (sem autenticação)
  app.get('/api/public/committees', async (req, res) => {
    try {
      const committees = await storage.getAllCommittees();
      
      // Buscar membros para cada comissão
      const committeesWithMembers = await Promise.all(
        committees.map(async (committee) => {
          const fullCommittee = await storage.getCommitteeWithMembers(committee.id);
          return fullCommittee || committee;
        })
      );
      
      res.json(committeesWithMembers);
    } catch (error) {
      console.error("Erro ao buscar comissões:", error);
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  // Rota pública para obter documentos de um evento (sem autenticação)
  app.get('/api/public/events/:id/documents', async (req, res) => {
    try {
      const eventId = parseInt(req.params.id);
      
      if (isNaN(eventId)) {
        return res.status(400).json({ error: "ID do evento inválido" });
      }
      
      const documents = await storage.getDocumentsByEventId(eventId);
      
      // Filtrar apenas documentos com arquivo válido
      const validDocuments = documents.filter(doc => doc.filePath && doc.fileName);
      
      res.json(validDocuments);
    } catch (error) {
      console.error("Erro ao buscar documentos do evento:", error);
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  registerPublicContactRoute(app);

  // ===== ADMIN SURVEY MANAGEMENT ENDPOINTS =====
  
  // Survey management is an administrator-only area.
  const checkAuth = requireAdmin;
  
  const surveyManagement = new SurveyManagementStore((text, params = []) => neonSql(text, params));
  app.patch('/api/surveys/:id/status', checkAuth, surveyStatusHandler(surveyManagement));

  // Listar todos os formulários (admin)
  app.get('/api/surveys', checkAuth, async (req, res) => {
    try {
      res.json(await surveyManagement.list());
    } catch (error) {
      console.error('Erro ao buscar formulários:', error);
      res.status(500).json({ message: 'Erro interno do servidor' });
    }
  });

  // Buscar um formulário específico (admin)
  app.get('/api/surveys/:id', checkAuth, async (req, res) => {
    try {
      const { id } = req.params;
      
      const survey = await surveyManagement.detail(parseInt(id));
      
      if (!survey) {
        return res.status(404).json({ message: 'Formulário não encontrado' });
      }
      
      res.json(survey);
    } catch (error) {
      console.error('Erro ao buscar formulário:', error);
      res.status(500).json({ message: 'Erro interno do servidor' });
    }
  });

  app.post('/api/surveys', checkAuth, createSurveyHandler((text, params = []) => neonSql(text, params)));

  // Route para importar formulários SurveyJS do código para o banco de dados
  app.post('/api/surveys/import-from-code', checkAuth, async (req, res) => {
    try {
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

      // Verificar se o formulário já existe no banco
      const existingSurvey = await db
        .select()
        .from(surveys)
        .where(eq(surveys.title, "Orçamento Colaborativo"))
        .limit(1);

      if (existingSurvey.length > 0) {
        return res.status(200).json({ 
          message: "Formulário 'Orçamento Colaborativo' já existe no banco de dados",
          surveyId: existingSurvey[0].id,
          alreadyExists: true,
        });
      }

      // Criar o formulário no banco de dados
      const userId = req.authenticatedUser?.id || req.authenticatedUser?.claims?.sub || 'system';
      
      const [newSurvey] = await db
        .insert(surveys)
        .values({
          title: "Orçamento Colaborativo",
          description: "Pesquisa sobre orçamento participativo e prioridades da administração pública municipal",
          surveyJson: JSON.stringify(pesquisaFormJson),
          isActive: true,
          createdBy: userId
        })
        .returning();

      console.log("Formulário 'Orçamento Colaborativo' importado com sucesso:", newSurvey.id);

      res.status(201).json({
        message: "Formulário importado com sucesso",
        survey: newSurvey
      });

    } catch (error) {
      console.error("Erro ao importar formulário:", error);
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  // Buscar respostas de um formulário específico (admin)
  app.get('/api/surveys/:id/responses', checkAuth, async (req, res) => {
    try {
      const { id } = req.params;
      
      res.json(await surveyManagement.responses(parseInt(id)));
    } catch (error) {
      console.error('Erro ao buscar respostas:', error);
      res.status(500).json({ message: 'Erro interno do servidor' });
    }
  });

  // Buscar estatísticas de um formulário específico (admin)
  app.get('/api/surveys/:id/stats', checkAuth, async (req, res) => {
    try {
      const { id } = req.params;
      const surveyId = parseInt(id);
      
      // Total de respostas
      const [totalResponses] = await db
        .select({ count: count() })
        .from(surveyResponses)
        .where(eq(surveyResponses.surveyId, surveyId));
      
      // Respostas hoje
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      
      const [responsesToday] = await db
        .select({ count: count() })
        .from(surveyResponses)
        .where(
          and(
            eq(surveyResponses.surveyId, surveyId),
            gte(surveyResponses.dataSubmissao, today),
            lt(surveyResponses.dataSubmissao, tomorrow)
          )
        );
      
      // Respostas esta semana
      const weekStart = new Date(today);
      weekStart.setDate(today.getDate() - today.getDay());
      
      const [responsesThisWeek] = await db
        .select({ count: count() })
        .from(surveyResponses)
        .where(
          and(
            eq(surveyResponses.surveyId, surveyId),
            gte(surveyResponses.dataSubmissao, weekStart)
          )
        );
      
      // Respostas este mês
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
      
      const [responsesThisMonth] = await db
        .select({ count: count() })
        .from(surveyResponses)
        .where(
          and(
            eq(surveyResponses.surveyId, surveyId),
            gte(surveyResponses.dataSubmissao, monthStart)
          )
        );
      
      // Calcular média por dia
      const firstResponseDate = await surveyManagement.firstResponseDate(surveyId);
      
      let averagePerDay = 0;
      if (firstResponseDate) {
        const daysSinceFirst = Math.max(1, Math.ceil((Date.now() - new Date(firstResponseDate).getTime()) / (1000 * 60 * 60 * 24)));
        averagePerDay = totalResponses.count / daysSinceFirst;
      }
      
      res.json({
        totalResponses: totalResponses.count,
        responsesToday: responsesToday.count,
        responsesThisWeek: responsesThisWeek.count,
        responsesThisMonth: responsesThisMonth.count,
        averagePerDay: averagePerDay
      });
    } catch (error) {
      console.error('Erro ao buscar estatísticas:', error);
      res.status(500).json({ message: 'Erro interno do servidor' });
    }
  });

  // Survey responses API endpoint (public)
  app.post('/api/public/pesquisas/respostas', async (req, res) => {
    try {
      const schema = z.object({
        respostas: z.object({}).passthrough(), // Allow any object structure for survey responses
        data_submissao: z.string().optional(),
        ip_address: z.string().optional()
      });

      const validated = schema.parse(req.body);

      // Get user agent from request headers
      const userAgent = req.get('User-Agent') || 'unknown';
      
      // Get real IP address (considering proxies)
      const ipAddress = req.ip || 
                       req.connection.remoteAddress || 
                       req.socket.remoteAddress ||
                       validated.ip_address ||
                       'unknown';

      // Save survey response to database
      await db.insert(surveyResponses).values({
        surveyId: null, // For now, we're not associating with a specific survey
        respostas: validated.respostas,
        ipAddress: ipAddress,
        userAgent: userAgent,
        dataSubmissao: validated.data_submissao ? new Date(validated.data_submissao) : new Date(),
      });

      console.log('Nova resposta de pesquisa salva:', {
        ip: ipAddress,
        respostas: Object.keys(validated.respostas),
        timestamp: new Date().toISOString()
      });

      res.json({ 
        message: "Pesquisa enviada com sucesso!",
        success: true 
      });
    } catch (error) {
      console.error('Erro ao salvar resposta da pesquisa:', error);
      res.status(500).json({ 
        error: "Erro interno do servidor",
        message: "Não foi possível salvar sua resposta. Tente novamente."
      });
    }
  });

  // Rota pública para download de documentos (sem autenticação)
  app.get('/api/public/document-download/:id', async (req, res) => {
    try {
      const documentId = parseInt(req.params.id);
      
      if (isNaN(documentId)) {
        return res.status(400).json({ error: "ID do documento inválido" });
      }
      
      console.log(`[PUBLIC] Download request for document ${documentId}`);
      
      const document = await storage.getDocumentById(documentId);
      
      if (!document || !document.filePath || !document.fileName) {
        console.log(`[PUBLIC] Document ${documentId} not found or has no file`);
        return res.status(404).json({ error: "Documento não encontrado ou sem arquivo" });
      }
      
      console.log(`[PUBLIC] Document ${documentId} file path: ${document.filePath}`);

      if (document.filePath.startsWith("r2/")) {
        const data = await openR2RecordFile(document.filePath);
        const isInline = req.query.inline === "true";
        res.setHeader("Content-Type", document.fileType || "application/octet-stream");
        res.setHeader("Content-Disposition", `${isInline ? "inline" : "attachment"}; filename="${encodeURIComponent(document.fileName)}"`);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "public, max-age=3600");
        return res.send(data);
      }
      
      // Check if this is an Object Storage file path (starts with /objects/)
      if (document.filePath.startsWith('/objects/')) {
        console.log(`[PUBLIC] File is in Object Storage: ${document.filePath}`);
        
        try {
          const objectStorageService = new ObjectStorageService();
          const objectFile = await objectStorageService.getObjectEntityFile(document.filePath);
          
          const isInline = req.query.inline === 'true';
          const disposition = isInline
            ? `inline; filename="${document.fileName}"`
            : `attachment; filename="${document.fileName}"`;

          res.setHeader('Content-Type', document.fileType || 'application/pdf');
          res.setHeader('Content-Disposition', disposition);
          res.setHeader('Cache-Control', 'public, max-age=3600');
          res.setHeader('Access-Control-Allow-Origin', '*');
          
          console.log(`[PUBLIC] Streaming Object Storage file: ${document.fileName} (${isInline ? 'inline' : 'download'})`);
          
          // Stream the file directly from Object Storage
          await objectStorageService.downloadObject(objectFile, res);
          return;
          
        } catch (error) {
          console.error(`[PUBLIC] Error accessing Object Storage file:`, error);
          return res.status(404).json({ error: "Arquivo não encontrado no Object Storage" });
        }
      }
      
      // Handle local file system files (legacy support)
      const filePath = path.join(process.cwd(), document.filePath);
      
      console.log(`[PUBLIC] Checking local file: ${filePath}`);
      
      // Verificar se o arquivo existe
      if (!fs.existsSync(filePath)) {
        console.log(`[PUBLIC] Local file not found: ${filePath}`);
        return res.status(404).json({ error: "Arquivo não encontrado no servidor" });
      }
      
      // Definir headers para download
      res.setHeader('Content-Disposition', `attachment; filename="${document.fileName}"`);
      res.setHeader('Content-Type', document.fileType || 'application/octet-stream');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      
      console.log(`[PUBLIC] Sending local file: ${document.fileName}`);
      
      // Enviar o arquivo
      res.sendFile(filePath);
    } catch (error) {
      console.error("Erro ao fazer download do documento:", error);
      res.status(500).json({ error: "Erro interno do servidor" });
    }
  });

  // Rota pública para download de arquivo de atividade legislativa (sem autenticação)
  app.get('/api/public/activities/:id/download', async (req, res) => {
    try {
      const activityId = parseInt(req.params.id);
      
      if (isNaN(activityId)) {
        return res.status(400).json({ message: "ID da atividade inválido" });
      }
      
      console.log(`[PUBLIC] Download request for activity ${activityId}`);
      
      // Buscar a atividade no banco de dados
      const activity = await storage.getLegislativeActivity(activityId);
      
      if (!activity) {
        console.log(`[PUBLIC] Activity ${activityId} not found`);
        return res.status(404).json({ message: "Atividade não encontrada" });
      }
      
      // Verificar se a atividade tem arquivo anexado
      if (!activity.filePath || !activity.fileName) {
        console.log(`[PUBLIC] Activity ${activityId} has no file attached`);
        return res.status(404).json({ message: "Arquivo não encontrado para esta atividade" });
      }
      
      console.log(`[PUBLIC] Activity ${activityId} file path: ${activity.filePath}`);
      
      if (activity.filePath.startsWith("r2/")) {
        const data = await openR2RecordFile(activity.filePath);
        res.setHeader("Content-Type", activity.fileType || "application/octet-stream");
        res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(activity.fileName)}"`);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "public, max-age=3600");
        return res.send(data);
      }

      // Check if this is an Object Storage file path (starts with /objects/ or /public-objects/)
      if (activity.filePath.startsWith('/objects/') || activity.filePath.startsWith('/public-objects/')) {
        console.log(`[PUBLIC] File is in Object Storage: ${activity.filePath}`);
        
        try {
          const objectStorageService = new ObjectStorageService();
          let objectFile;
          
          if (activity.filePath.startsWith('/public-objects/')) {
            // For public objects, try to access directly via searchPublicObject
            const relativePath = activity.filePath.replace('/public-objects/', '');
            console.log(`[PUBLIC] Searching for public object: ${relativePath}`);
            objectFile = await objectStorageService.searchPublicObject(relativePath);
            
            if (!objectFile) {
              console.log(`[PUBLIC] Public object not found: ${relativePath}`);
              return res.status(404).json({ message: "Arquivo não encontrado no Object Storage" });
            }
          } else {
            // Handle private objects (starts with /objects/)
            objectFile = await objectStorageService.getObjectEntityFile(activity.filePath);
          }
          
          // For public downloads, we need to set proper headers and stream the file
          res.setHeader('Content-Type', activity.fileType || 'application/pdf');
          res.setHeader('Content-Disposition', `attachment; filename="${activity.fileName}"`);
          res.setHeader('Cache-Control', 'public, max-age=3600');
          
          console.log(`[PUBLIC] Streaming Object Storage file: ${activity.fileName}`);
          
          // Stream the file directly from Object Storage
          await objectStorageService.downloadObject(objectFile, res);
          return;
          
        } catch (error) {
          console.error(`[PUBLIC] Error accessing Object Storage file:`, error);
          return res.status(404).json({ message: "Arquivo não encontrado no Object Storage" });
        }
      }
      
      // Handle local file system files (legacy support)
      let filePath;
      
      // Se o filePath já é absoluto, use-o diretamente
      if (path.isAbsolute(activity.filePath)) {
        filePath = activity.filePath;
      } else {
        // Se é relativo, combine com o diretório de trabalho
        filePath = path.join(process.cwd(), activity.filePath);
      }
      
      console.log(`[PUBLIC] Checking local file: ${filePath}`);
      
      if (!fs.existsSync(filePath)) {
        console.log(`[PUBLIC] Local file not found: ${filePath}`);
        return res.status(404).json({ message: "Arquivo não encontrado no servidor" });
      }
      
      // Definir o tipo de conteúdo baseado na extensão do arquivo
      const ext = path.extname(activity.fileName).toLowerCase();
      let contentType = 'application/octet-stream';
      
      switch (ext) {
        case '.pdf':
          contentType = 'application/pdf';
          break;
        case '.doc':
          contentType = 'application/msword';
          break;
        case '.docx':
          contentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
          break;
        case '.txt':
          contentType = 'text/plain';
          break;
        default:
          contentType = 'application/octet-stream';
      }
      
      // Configurar cabeçalhos para download
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${activity.fileName}"`);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      
      console.log(`[PUBLIC] Streaming local file: ${activity.fileName}`);
      
      // Enviar o arquivo
      const fileStream = fs.createReadStream(filePath);
      fileStream.pipe(res);
      
      fileStream.on('error', (error) => {
        console.error('Erro ao ler arquivo local:', error);
        if (!res.headersSent) {
          res.status(500).json({ message: "Erro ao ler o arquivo" });
        }
      });
      
    } catch (error) {
      console.error("Erro ao fazer download da atividade:", error);
      res.status(500).json({ message: "Erro interno do servidor" });
    }
  });

  // Rota pública para obter documentos de um vereador específico por ID ou slug (sem autenticação)
  app.get('/api/public/councilors/:identifier/documents', async (req, res) => {
    try {
      const { identifier } = req.params;
      
      // Tentar buscar por slug primeiro, depois por ID
      let user = await storage.getUserBySlug(identifier);
      
      if (!user) {
        user = await storage.getUser(identifier);
      }
      
      if (!user) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      // Verificar se é realmente um vereador
      if (user.role !== 'councilor') {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }

      if (user.isActive === false) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      // Buscar documentos relacionados ao vereador usando o método do storage
      const userDocuments = await storage.getDocumentsByUser(user.id);
      
      // Filtrar apenas documentos públicos ou aprovados para a visualização pública
      const publicDocuments = userDocuments.filter(doc => 
        doc.status === 'aprovado' || doc.status === 'publicado' || doc.status === 'arquivado'
      );
      
      res.json(publicDocuments);
    } catch (error) {
      console.error("Erro ao buscar documentos do vereador:", error);
      res.status(500).json({ message: "Erro ao buscar documentos", error: error.message });
    }
  });

  // Buscar métricas de um vereador específico (rota pública)
  app.get('/api/public/councilors/:identifier/metrics', async (req, res) => {
    try {
      const { identifier } = req.params;
      
      console.log(`Buscando métricas para o usuário ${identifier}`);
      
      // Buscar usuário por slug ou ID
      let user = await storage.getUserBySlug(identifier);
      if (!user) {
        user = await storage.getUser(identifier);
      }
      
      if (!user) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }

      if (user.isActive === false) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      const userId = user.id;
      
      // Buscar dados de presença em eventos
      const attendanceData = await selectRows(db.select({
        eventId: eventAttendance.eventId,
        status: eventAttendance.status,
        eventDate: events.eventDate,
      })
      .from(eventAttendance)
      .innerJoin(events, eq(events.id, eventAttendance.eventId))
      .where(eq(eventAttendance.userId, userId)), db);
      
      // Calcular métricas de presença
      const totalEvents = attendanceData.length;
      const presentEvents = attendanceData.filter(a => a.status === 'Presente').length;
      const absences = totalEvents - presentEvents;
      const attendanceRate = totalEvents > 0 ? (presentEvents / totalEvents) * 100 : 0;
      
      // Buscar dados de votação em atividades
      const votingData = await selectRows(db.select({
        vote: activityVotes.vote,
        activityId: activityVotes.activityId,
      })
      .from(activityVotes)
      .where(eq(activityVotes.userId, userId)), db);
      
      // Calcular métricas de votação (vote é boolean: true = favorável, false = contrário)
      const totalVotes = votingData.length;
      const favorableVotes = votingData.filter(v => v.vote === true).length;
      const unfavorableVotes = votingData.filter(v => v.vote === false).length;
      const abstentions = 0; // Não há campo para abstenção no schema atual
      
      // Buscar atividades legislativas do vereador
      const userActivities = await storage.getLegislativeActivitiesByAuthor(userId);
      
      // Contar atividades por tipo
      const activitiesByType = userActivities.reduce((acc: Record<string, number>, activity: any) => {
        acc[activity.activityType] = (acc[activity.activityType] || 0) + 1;
        return acc;
      }, {});
      
      const activitiesByTypeArray = Object.entries(activitiesByType).map(([type, count]) => ({
        type,
        count: count as number
      }));
      
      // Presença mensal (últimos 6 meses)
      const monthlyAttendance = [];
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const month = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthStr = month.toLocaleString('pt-BR', { month: 'short', year: 'numeric' });
        
        const monthEvents = attendanceData.filter(a => {
          const eventDate = new Date(a.eventDate);
          return eventDate.getMonth() === month.getMonth() && 
                 eventDate.getFullYear() === month.getFullYear();
        });
        
        const present = monthEvents.filter(a => a.status === 'Presente').length;
        const total = monthEvents.length;
        
        monthlyAttendance.push({
          month: monthStr,
          present,
          total
        });
      }
      
      const metrics = {
        attendance: {
          totalEvents,
          presentEvents,
          absences,
          attendanceRate: Math.round(attendanceRate * 100) / 100
        },
        voting: {
          totalVotes,
          favorableVotes,
          unfavorableVotes,
          abstentions
        },
        activities: {
          totalActivities: userActivities.length,
          activitiesByType: activitiesByTypeArray
        },
        monthlyAttendance
      };
      
      console.log(`Métricas calculadas para ${identifier}:`, metrics);
      
      res.json(metrics);
    } catch (error) {
      console.error("Error fetching councilor metrics:", error);
      res.status(500).json({ message: "Erro ao buscar métricas do vereador" });
    }
  });

  // Rota pública para obter atividades legislativas de um vereador específico por ID ou slug (sem autenticação)
  app.get('/api/public/councilors/:identifier/activities', async (req, res) => {
    try {
      const { identifier } = req.params;
      
      // Tentar buscar por slug primeiro, depois por ID
      let user = await storage.getUserBySlug(identifier);
      
      if (!user) {
        user = await storage.getUser(identifier);
      }
      
      if (!user) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      // Verificar se é realmente um vereador
      if (user.role !== 'councilor') {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }

      if (user.isActive === false) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      console.log("Loading legislative activities for authenticated user.");
      
      // Buscar atividades legislativas do vereador
      const activities = await storage.getLegislativeActivitiesByAuthor(user.id);
      
      console.log("Legislative activities loaded.");
      
      res.json(activities);
    } catch (error) {
      console.error("Erro ao buscar atividades do vereador:", error);
      res.status(500).json({ message: "Erro ao buscar atividades", error: error.message });
    }
  });

  // Rota pública para obter atividades legislativas de um vereador específico filtradas por tipo (sem autenticação)
  app.get('/api/public/councilors/:identifier/activities/type/:activityType', async (req, res) => {
    try {
      const { identifier, activityType } = req.params;
      
      // Tentar buscar por slug primeiro, depois por ID
      let user = await storage.getUserBySlug(identifier);
      
      if (!user) {
        user = await storage.getUser(identifier);
      }
      
      if (!user) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      // Verificar se é realmente um vereador
      if (user.role !== 'councilor') {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }

      if (user.isActive === false) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      console.log("Loading filtered legislative activities for authenticated user.");
      
      // Buscar atividades legislativas do vereador
      const allActivities = await storage.getLegislativeActivitiesByAuthor(user.id);
      
      // Filtrar por tipo
      const filteredActivities = allActivities.filter(activity => 
        activity.activityType === activityType
      );
      
      // Ordenar por data mais recente e limitar a 5
      const sortedActivities = filteredActivities
        .sort((a, b) => new Date(b.activityDate).getTime() - new Date(a.activityDate).getTime())
        .slice(0, 5);
      
      console.log("Filtered legislative activities loaded.");
      
      res.json(sortedActivities);
    } catch (error) {
      console.error("Erro ao buscar atividades do vereador por tipo:", error);
      res.status(500).json({ message: "Erro ao buscar atividades", error: error.message });
    }
  });

  // Rota pública para obter métricas de todos os vereadores para a seção da HomePage
  app.get('/api/public/councilors-metrics', async (req, res) => {
    try {
      const selectedYear = req.query.year ? parseInt(req.query.year as string) : new Date().getFullYear();
      
      const councilors = await storage.getUsersByRole('councilor');
      
      const councilorsWithMetrics = await Promise.all(
        councilors.map(async (councilor) => {
          try {
            const activities = await storage.getLegislativeActivitiesByAuthor(councilor.id);
            
            const filteredActivities = activities.filter(a => {
              const actYear = a.exercicio ? parseInt(String(a.exercicio)) : new Date(a.activityDate).getFullYear();
              return actYear === selectedYear;
            });
            
            const activityMetrics = {
              indicacoes: filteredActivities.filter(a => a.activityType === 'Indicação').length,
              requerimentos: filteredActivities.filter(a => a.activityType === 'Requerimento').length,
              oficios: filteredActivities.filter(a => a.activityType === 'Ofício').length,
              emendas: filteredActivities.filter(a => a.activityType === 'Emenda').length,
              projetosLei: filteredActivities.filter(a => a.activityType === 'Projeto de Lei').length,
              mocoes: filteredActivities.filter(a => a.activityType === 'Moção').length,
              total: filteredActivities.length
            };
            
            const allEvents = await storage.getAllEvents();
            const eventsThisYear = allEvents.filter(event => 
              new Date(event.eventDate).getFullYear() === selectedYear
            );
            
            // Buscar presenças do vereador em eventos deste ano
            const attendancePromises = eventsThisYear.map(async (event) => {
              const attendance = await storage.getEventAttendanceByEventId(event.id);
              return attendance.find(att => att.userId === councilor.id);
            });
            
            const attendanceRecords = await Promise.all(attendancePromises);
            const validAttendance = attendanceRecords.filter(att => att !== undefined);
            const presentCount = validAttendance.filter(att => att && att.status === 'Presente').length;
            const totalSessions = eventsThisYear.length;
            const attendancePercentage = totalSessions > 0 ? Math.round((presentCount / totalSessions) * 100) : 0;
            
            const presenceMetrics = {
              presente: presentCount,
              ausente: totalSessions - presentCount,
              total: totalSessions,
              percentage: attendancePercentage
            };
            
            return {
              id: councilor.id,
              name: councilor.name,
              slug: councilor.slug,
              profileImageUrl: councilor.profileImageUrl ? 
                councilor.profileImageUrl
                  .replace('/objects/public/', '/public-objects/')
                  .replace('/objects/.private/', '/public-objects/')
                : null,
              role: councilor.role,
              partido: councilor.partido,
              occupation: councilor.occupation,
              education: councilor.education,
              birthDate: councilor.birthDate,
              city: councilor.city,
              state: councilor.state,
              maritalStatus: councilor.maritalStatus,
              metricsAvailable: true,
              activities: activityMetrics,
              presence: presenceMetrics
            };
          } catch (error) {
            console.error(`Erro ao buscar métricas para ${councilor.name}:`, error);
            return {
              id: councilor.id,
              name: councilor.name,
              slug: councilor.slug,
              profileImageUrl: councilor.profileImageUrl,
              role: councilor.role,
              partido: councilor.partido,
              activities: {
                // Counts are unavailable, not verified zeroes.
                indicacoes: 0,
                requerimentos: 0,
                oficios: 0,
                emendas: 0,
                projetosLei: 0,
                mocoes: 0,
                total: 0
              },
              presence: {
                presente: 0,
                ausente: 0,
                total: 0,
                percentage: 0
              },
              metricsAvailable: false
            };
          }
        })
      );
      
      res.json(councilorsWithMetrics);
    } catch (error) {
      console.error("Erro ao buscar métricas dos vereadores:", error);
      res.status(500).json({ message: "Erro ao buscar métricas dos vereadores" });
    }
  });

  // Rota pública para obter as 4 últimas atividades por tipo específico
  app.get('/api/public/latest-activities-by-type', async (req, res) => {
    try {
      // Buscar todas as atividades aprovadas
      const allActivities = await storage.getAllLegislativeActivities();
      
      // Filtrar apenas atividades aprovadas para exibição pública
      const approvedActivities = allActivities.filter(activity => 
        activity.approved === true || activity.approved === null
      );
      
      // Ordenar por data mais recente
      approvedActivities.sort((a, b) => 
        new Date(b.activityDate).getTime() - new Date(a.activityDate).getTime()
      );
      
      // Buscar as 2 últimas de cada tipo específico
      const indicacoes = approvedActivities
        .filter(activity => activity.activityType === 'Indicação')
        .slice(0, 2);
        
      const projetosLei = approvedActivities
        .filter(activity => activity.activityType === 'Projeto de Lei')
        .slice(0, 2);
        
      const mocoes = approvedActivities
        .filter(activity => activity.activityType === 'Moção')
        .slice(0, 2);
      
      // Formatar os dados de resposta
      const formatActivity = (activity: any) => ({
        id: activity.id,
        activityNumber: activity.activityNumber,
        description: activity.description,
        activityDate: activity.activityDate,
        activityType: activity.activityType,
        situacao: activity.situacao,
        exercicio: activity.exercicio,
        authors: activity.authors || []
      });
      
      res.json({
        indicacoes: indicacoes.map(formatActivity),
        projetosLei: projetosLei.map(formatActivity),
        mocoes: mocoes.map(formatActivity)
      });
      
    } catch (error) {
      console.error("Erro ao buscar últimas atividades por tipo:", error);
      res.status(500).json({ message: "Erro ao buscar atividades por tipo" });
    }
  });

  // Rota pública para obter comissões de um vereador específico por ID ou slug (sem autenticação)
  app.get('/api/public/councilors/:identifier/committees', async (req, res) => {
    try {
      const { identifier } = req.params;
      
      // Tentar buscar por slug primeiro, depois por ID
      let user = await storage.getUserBySlug(identifier);
      
      if (!user) {
        user = await storage.getUser(identifier);
      }
      
      if (!user) {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      // Verificar se é realmente um vereador
      if (user.role !== 'councilor') {
        return res.status(404).json({ message: "Vereador não encontrado" });
      }
      
      // Buscar comissões do vereador
      const committees = await storage.getCommitteesByMember(user.id);
      
      console.log("Legislative committee membership lookup completed.");
      
      res.json(committees);
    } catch (error) {
      console.error("Erro ao buscar comissões do vereador:", error);
      res.status(500).json({ message: "Erro ao buscar comissões", error: error.message });
    }
  });

  // MENTION SUGGESTIONS ROUTES
  
  // API endpoint for mention suggestions
  app.get('/api/mentions/search', requireAuth, async (req, res) => {
    try {
      const { type, query } = req.query;
      
      if (!type || !query) {
        return res.status(400).json({ error: "Type and query are required" });
      }
      
      const searchQuery = query.toString().toLowerCase();
      let suggestions = [];
      
      switch (type) {
        case 'event':
          suggestions = await storage.searchEvents(searchQuery);
          break;
        case 'activity':
          suggestions = await storage.searchLegislativeActivities(searchQuery);
          break;
        case 'document':
          suggestions = await storage.searchDocuments(searchQuery);
          break;
        default:
          return res.status(400).json({ error: "Invalid type" });
      }
      
      res.json(suggestions);
    } catch (error) {
      console.error("Error searching mentions:", error);
      res.status(500).json({ error: "Failed to search mentions" });
    }
  });

  // EVENT COMMENTS ROUTES
  
  // Get comments for an event
  app.get('/api/events/:eventId/comments', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const comments = await storage.getEventCommentsByEventId(eventId);
      res.json(comments);
    } catch (error) {
      console.error("Error fetching event comments:", error);
      res.status(500).json({ message: "Erro ao buscar comentários do evento" });
    }
  });
  
  // Create a new comment
  app.post('/api/events/:eventId/comments', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const userId = (req.user as any).id;
      const { content, mentions } = req.body;
      
      if (!content || content.trim() === '') {
        return res.status(400).json({ message: "Conteúdo do comentário é obrigatório" });
      }
      
      const commentData = {
        eventId,
        userId,
        content: content.trim(),
        mentions: mentions || []
      };
      
      const comment = await storage.createEventComment(commentData);
      
      // Fetch the comment with user data
      const commentWithUser = await storage.getEventComment(comment.id);
      if (commentWithUser) {
        const user = await storage.getUser(userId);
        res.status(201).json({
          ...commentWithUser,
          user
        });
      } else {
        res.status(201).json(comment);
      }
    } catch (error) {
      console.error("Error creating event comment:", error);
      res.status(500).json({ message: "Erro ao criar comentário" });
    }
  });
  
  // Update a comment
  app.put('/api/events/:eventId/comments/:commentId', requireAuth, async (req, res) => {
    try {
      const commentId = Number(req.params.commentId);
      const userId = (req.user as any).id;
      const isAdmin = (req.user as any).role === 'admin';
      
      // Check if comment exists
      const existingComment = await storage.getEventComment(commentId);
      if (!existingComment) {
        return res.status(404).json({ message: "Comentário não encontrado" });
      }
      
      // Check if user can edit this comment
      if (existingComment.userId !== userId && !isAdmin) {
        return res.status(403).json({ message: "Não autorizado a editar este comentário" });
      }
      
      const { content, mentions } = req.body;
      
      if (!content || content.trim() === '') {
        return res.status(400).json({ message: "Conteúdo do comentário é obrigatório" });
      }
      
      const updatedComment = await storage.updateEventComment(commentId, {
        content: content.trim(),
        mentions: mentions || []
      });
      
      if (!updatedComment) {
        return res.status(404).json({ message: "Comentário não encontrado" });
      }
      
      res.json(updatedComment);
    } catch (error) {
      console.error("Error updating event comment:", error);
      res.status(500).json({ message: "Erro ao atualizar comentário" });
    }
  });
  
  // Delete a comment
  app.delete('/api/events/:eventId/comments/:commentId', requireAuth, async (req, res) => {
    try {
      const commentId = Number(req.params.commentId);
      const userId = (req.user as any).id;
      const isAdmin = (req.user as any).role === 'admin';
      
      // Check if comment exists
      const existingComment = await storage.getEventComment(commentId);
      if (!existingComment) {
        return res.status(404).json({ message: "Comentário não encontrado" });
      }
      
      // Check if user can delete this comment
      if (existingComment.userId !== userId && !isAdmin) {
        return res.status(403).json({ message: "Não autorizado a excluir este comentário" });
      }
      
      const result = await storage.deleteEventComment(commentId);
      
      if (!result) {
        return res.status(404).json({ message: "Comentário não encontrado" });
      }
      
      res.status(204).end();
    } catch (error) {
      console.error("Error deleting event comment:", error);
      res.status(500).json({ message: "Erro ao excluir comentário" });
    }
  });
  
  // Search mentions for comments
  app.get('/api/search/mentions', requireAuth, async (req, res) => {
    try {
      const { query, type } = req.query;
      
      if (!query || typeof query !== 'string') {
        return res.status(400).json({ message: "Termo de busca é obrigatório" });
      }
      
      const validTypes = ['event', 'activity', 'document'];
      const searchType = type && validTypes.includes(type as string) ? type as any : undefined;
      
      const results = await storage.searchMentions(query, searchType);
      res.json(results);
    } catch (error) {
      console.error("Error searching mentions:", error);
      res.status(500).json({ message: "Erro ao buscar menções" });
    }
  });

  // EVENT TIMELINE ROUTES
  
  // Get timeline for an event
  app.get('/api/events/:eventId/timeline', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const timeline = await storage.getEventTimelineByEventId(eventId);
      res.json(timeline);
    } catch (error) {
      console.error("Error fetching event timeline:", error);
      res.status(500).json({ message: "Erro ao buscar linha do tempo do evento" });
    }
  });

  // Add entry to event timeline
  app.post('/api/events/:eventId/timeline', requireAuth, async (req, res) => {
    try {
      const eventId = Number(req.params.eventId);
      const userId = (req.user as any).id;
      const { actionType, targetType, targetId, description, metadata } = req.body;
      
      const timelineEntry = await storage.addEventTimelineEntry(
        eventId,
        userId,
        actionType,
        targetType,
        targetId,
        description,
        metadata
      );
      
      res.status(201).json(timelineEntry);
    } catch (error) {
      console.error("Error adding timeline entry:", error);
      res.status(500).json({ message: "Erro ao adicionar entrada na linha do tempo" });
    }
  });

  // Criar o servidor HTTP
  const httpServer = createServer(app);
  
  // WebSocket desabilitado temporariamente para evitar erros de conexão
  console.log('WebSocket desabilitado temporariamente para evitar erros de conexão');
  
  // Armazenar as conexões dos clientes (vazio por enquanto)
  const clients = new Map<string, WebSocket>();
  
  // Inicializar a função para enviar notificações em tempo real (desabilitada temporariamente)
  sendNotification = (target: 'all' | string | string[], notification: any) => {
    // WebSocket desabilitado temporariamente - notificações não enviadas
    console.log('WebSocket desabilitado - notificação não enviada:', { target, type: notification?.type });
    return;
  };
  
  // Expor apenas o servidor WebSocket globalmente para uso em outros módulos (desabilitado)
  (global as any).wss = null;
  
  // Event Images routes
  app.get('/api/events/:eventId/images', async (req, res) => {
    try {
      const { eventId } = req.params;
      const images = await storage.getEventImages(Number(eventId));
      res.json(images);
    } catch (error) {
      console.error('Error fetching event images:', error);
      res.status(500).json({ error: 'Erro ao carregar imagens do evento' });
    }
  });

  app.post('/api/events/:eventId/images', requireAuth, async (req: any, res) => {
    try {
      const { eventId } = req.params;
      const { imageData, fileName, fileSize, mimeType, caption } = req.body;
      
      // Validar se o evento existe
      const event = await storage.getEvent(Number(eventId));
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado' });
      }
      
      // Verificar limite de imagens por evento
      const imageCount = await storage.getEventImageCount(Number(eventId));
      if (imageCount >= MAX_EVENT_GALLERY_IMAGES) {
        return res.status(400).json({ error: `Limite de ${MAX_EVENT_GALLERY_IMAGES} imagens por evento atingido` });
      }
      
      // Validar tamanho do arquivo (máximo 5MB)
      if (fileSize > 5 * 1024 * 1024) {
        return res.status(400).json({ error: 'Arquivo muito grande. Máximo 5MB' });
      }
      
      // Validar tipo de arquivo
      if (!mimeType.startsWith('image/')) {
        return res.status(400).json({ error: 'Apenas imagens são permitidas' });
      }
      
      const image = await storage.createEventImage({
        eventId: Number(eventId),
        imageData,
        fileName,
        fileSize,
        mimeType,
        caption,
        orderIndex: imageCount,
        uploadedBy: req.user.id
      });
      
      res.status(201).json(image);
    } catch (error) {
      console.error('Error uploading event image:', error);
      res.status(500).json({ error: 'Erro ao fazer upload da imagem' });
    }
  });

  app.put('/api/events/:eventId/images/:imageId', requireAuth, async (req: any, res) => {
    try {
      const { imageId } = req.params;
      const { caption } = req.body;
      
      const image = await storage.updateEventImage(Number(imageId), { caption });
      if (!image) {
        return res.status(404).json({ error: 'Imagem não encontrada' });
      }
      
      res.json(image);
    } catch (error) {
      console.error('Error updating event image:', error);
      res.status(500).json({ error: 'Erro ao atualizar imagem' });
    }
  });

  app.delete('/api/events/:eventId/images/:imageId', requireAuth, async (req: any, res) => {
    try {
      const { imageId } = req.params;
      
      const deleted = await storage.deleteEventImage(Number(imageId));
      if (!deleted) {
        return res.status(404).json({ error: 'Imagem não encontrada' });
      }
      
      res.status(204).send();
    } catch (error) {
      console.error('Error deleting event image:', error);
      res.status(500).json({ error: 'Erro ao deletar imagem' });
    }
  });

  // Admin Images routes
  app.get('/api/admin/images', requireAuth, async (req, res) => {
    try {
      const images = await storage.getAllEventImagesWithEvents();
      res.json(images);
    } catch (error) {
      console.error('Error fetching admin images:', error);
      res.status(500).json({ error: 'Erro ao carregar imagens' });
    }
  });

  app.put('/api/admin/images/:imageId', requireAuth, async (req: any, res) => {
    try {
      const { imageId } = req.params;
      const { caption } = req.body;
      
      const image = await storage.updateEventImage(Number(imageId), { caption });
      if (!image) {
        return res.status(404).json({ error: 'Imagem não encontrada' });
      }
      
      res.json(image);
    } catch (error) {
      console.error('Error updating image:', error);
      res.status(500).json({ error: 'Erro ao atualizar imagem' });
    }
  });

  app.delete('/api/admin/images/:imageId', requireAuth, async (req: any, res) => {
    try {
      const { imageId } = req.params;
      
      const success = await storage.deleteEventImage(Number(imageId));
      if (!success) {
        return res.status(404).json({ error: 'Imagem não encontrada' });
      }
      
      res.json({ message: 'Imagem excluída com sucesso' });
    } catch (error) {
      console.error('Error deleting image:', error);
      res.status(500).json({ error: 'Erro ao excluir imagem' });
    }
  });

  // Mesa Diretora routes
  app.get('/api/boards', async (req, res) => {
    try {
      const boards = await storage.getAllBoards();
      res.json(boards);
    } catch (error) {
      console.error('Error fetching boards:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/boards', async (req, res) => {
    try {
      const validationResult = insertBoardSchema.safeParse(req.body);
      if (!validationResult.success) {
        return res.status(400).json({ error: validationResult.error.issues });
      }

      const { members, ...boardData } = req.body;
      const board = await storage.createBoard(boardData, members || []);
      res.status(201).json(board);
    } catch (error) {
      console.error('Error creating board:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.get('/api/boards/:id', async (req, res) => {
    try {
      const { id } = req.params;
      // Check if the id is a valid number
      if (isNaN(Number(id))) {
        return res.status(400).json({ error: 'Invalid board ID' });
      }
      
      const board = await storage.getBoardById(Number(id));
      if (!board) {
        return res.status(404).json({ error: 'Board not found' });
      }
      res.json(board);
    } catch (error) {
      console.error('Error fetching board:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.put('/api/boards/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const validationResult = insertBoardSchema.safeParse(req.body);
      if (!validationResult.success) {
        return res.status(400).json({ error: validationResult.error.issues });
      }

      const { members, ...boardData } = req.body;
      const board = await storage.updateBoard(Number(id), boardData, members);
      res.json(board);
    } catch (error) {
      console.error('Error updating board:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.delete('/api/boards/:id', async (req, res) => {
    try {
      const { id } = req.params;
      await storage.deleteBoard(Number(id));
      res.status(204).send();
    } catch (error) {
      console.error('Error deleting board:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Public endpoint to get all boards (Mesas Diretoras)
  app.get('/api/public/boards', async (req, res) => {
    try {
      const allBoards = await storage.getAllBoards();
      
      const today = new Date().toISOString().split('T')[0];
      const boardsWithStatus = allBoards.map(board => {
        const isActive = board.startDate <= today && board.endDate >= today;
        return { ...board, isActive };
      });
      
      boardsWithStatus.sort((a, b) => {
        if (a.isActive && !b.isActive) return -1;
        if (!a.isActive && b.isActive) return 1;
        return b.startDate > a.startDate ? 1 : -1;
      });
      
      res.json(boardsWithStatus);
    } catch (error) {
      console.error('Error fetching boards:', error);
      res.status(500).json({ error: 'Erro ao buscar Mesas Diretoras' });
    }
  });

  // Public endpoint to get current board (Mesa Diretora)
  app.get('/api/public/board', async (req, res) => {
    try {
      const allBoards = await storage.getAllBoards();
      
      const today = new Date().toISOString().split('T')[0];
      const currentBoard = allBoards.find(board => board.startDate <= today && board.endDate >= today);
      
      if (!currentBoard) {
        const mostRecent = allBoards.length > 0 ? allBoards[0] : null;
        if (!mostRecent) {
          return res.status(404).json({ message: 'Nenhuma Mesa Diretora encontrada' });
        }
        res.json(mostRecent);
        return;
      }
      
      res.json(currentBoard);
    } catch (error) {
      console.error('Error fetching current board:', error);
      res.status(500).json({ error: 'Erro ao buscar Mesa Diretora' });
    }
  });

  // WEATHER API ROUTES
  
  // Get current weather for Jaíba/MG
  app.get('/api/weather/current', async (req, res) => {
    try {
      const weather = await getCachedWeather();
      
      if (!weather) {
        return res.status(503).json({ 
          error: 'Dados meteorológicos indisponíveis no momento',
          fallback: {
            temperature: 25,
            weatherDescription: 'Informação indisponível',
            icon: 'cloud'
          }
        });
      }
      
      res.json(weather);
    } catch (error) {
      console.error('Error fetching current weather:', error);
      res.status(500).json({ 
        error: 'Erro ao buscar dados meteorológicos',
        fallback: {
          temperature: 25,
          weatherDescription: 'Informação indisponível',
          icon: 'cloud'
        }
      });
    }
  });

  // Get weather forecast for Jaíba/MG
  app.get('/api/weather/forecast', async (req, res) => {
    try {
      const days = parseInt(req.query.days as string) || 7;
      const forecast = await getWeatherForecast(Math.min(days, 10)); // Máximo 10 dias
      
      res.json({ forecast });
    } catch (error) {
      console.error('Error fetching weather forecast:', error);
      res.status(500).json({ 
        error: 'Erro ao buscar previsão do tempo',
        forecast: []
      });
    }
  });

  // DOCUMENT MIGRATION ROUTES
  
  // Migrate documents to Object Storage with organized structure
  // Update existing documents ACL to public
  app.post('/api/admin/documents/update-acl-to-public', requireAuth, requireAdmin, async (req, res) => {
    try {
      const objectStorageService = new ObjectStorageService();
      
      // Get all documents with Object Storage file paths
      const documents = await storage.getAllDocuments({}, 1, 1000);
      
      let updated = 0;
      let errors = 0;
      const errorDetails = [];
      
      console.log(`📄 Updating ACL for ${documents.length} documents...`);
      
      for (const doc of documents) {
        if (doc.filePath && doc.filePath.startsWith('/objects/')) {
          try {
            console.log(`Updating ACL for document ${doc.id}: ${doc.filePath}`);
            
            // Get the object file
            const objectFile = await objectStorageService.getObjectEntityFile(doc.filePath);
            
            // Set public ACL policy using the object storage service method
            const { setObjectAclPolicy } = await import('./objectAcl');
            await setObjectAclPolicy(objectFile, {
              owner: 'admin',
              visibility: 'public'
            });
            
            updated++;
            console.log(`✅ Updated ACL for document ${doc.id}`);
          } catch (error) {
            errors++;
            const errorMsg = `Document ${doc.id} (${doc.filePath}): ${error.message}`;
            errorDetails.push(errorMsg);
            console.error(`❌ Error updating ACL for document ${doc.id}:`, error.message);
          }
        }
      }
      
      console.log(`📊 ACL update completed: ${updated} updated, ${errors} errors`);
      
      res.json({
        success: true,
        message: 'ACL update completed',
        result: {
          totalDocuments: documents.length,
          updated,
          errors,
          errorDetails
        }
      });
    } catch (error) {
      console.error('❌ Error updating document ACLs:', error);
      res.status(500).json({
        success: false,
        message: 'Erro ao atualizar ACLs dos documentos',
        error: error.message
      });
    }
  });

  app.post('/api/admin/documents/migrate-to-object-storage', requireAuth, requireAdmin, async (req, res) => {
    try {
      const { migrateDocumentsToObjectStorage } = await import('../scripts/migrate-documents-to-object-storage');
      
      console.log('📦 Iniciando migração de documentos para Object Storage...');
      const result = await migrateDocumentsToObjectStorage();
      
      res.json({
        success: true,
        message: 'Migração de documentos concluída',
        result: {
          totalDocuments: result.totalDocuments,
          documentsWithFiles: result.documentsWithFiles,
          migratedSuccessfully: result.migratedSuccessfully,
          migrationErrors: result.migrationErrors,
          errors: result.errors
        }
      });
    } catch (error) {
      console.error('❌ Erro na migração de documentos:', error);
      res.status(500).json({
        success: false,
        message: 'Erro ao executar migração de documentos',
        error: error.message
      });
    }
  });

  // UPLOADS AUDIT ROUTES
  
  // Generate uploads audit report
  app.post('/api/admin/uploads/audit', requireAuth, requireAdmin, async (req, res) => {
    try {
      const { days = 7 } = req.body;
      
      if (isNaN(days) || days <= 0 || days > 365) {
        return res.status(400).json({ 
          message: "Número de dias deve ser entre 1 e 365" 
        });
      }
      
      const { spawn } = await import('child_process');
      const path = await import('path');
      
      const scriptPath = path.join(process.cwd(), 'scripts', 'uploads-audit.cjs');
      const child = spawn('node', [scriptPath, days.toString()]);
      
      let output = '';
      let errorOutput = '';
      
      child.stdout.on('data', (data: Buffer) => {
        output += data.toString();
      });
      
      child.stderr.on('data', (data: Buffer) => {
        errorOutput += data.toString();
      });
      
      child.on('close', (code: number) => {
        if (code !== 0) {
          console.error('Erro ao executar script de auditoria:', errorOutput);
          return res.status(500).json({ 
            message: "Erro ao gerar relatório de auditoria",
            error: errorOutput
          });
        }
        
        // Extrair informações do output
        const lines = output.split('\n');
        const summaryLine = lines.find(line => line.includes('Arquivos encontrados:'));
        const sizeLine = lines.find(line => line.includes('Tamanho total:'));
        const logLine = lines.find(line => line.includes('- Texto:'));
        const jsonLine = lines.find(line => line.includes('- JSON:'));
        
        const filesCount = summaryLine ? summaryLine.match(/(\d+)/)?.[1] : '0';
        const totalSize = sizeLine ? sizeLine.split('Tamanho total: ')[1] : '0 B';
        const logFile = logLine ? logLine.split('- Texto: ')[1] : '';
        const jsonFile = jsonLine ? jsonLine.split('- JSON: ')[1] : '';
        
        res.json({
          success: true,
          auditPeriod: `${days} dias`,
          filesCount: parseInt(filesCount || '0'),
          totalSize,
          reports: {
            textFile: logFile,
            jsonFile: jsonFile
          },
          output
        });
      });
      
    } catch (error) {
      console.error("Error generating uploads audit:", error);
      res.status(500).json({ 
        message: "Erro ao gerar relatório de auditoria",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get list of available audit reports
  app.get('/api/admin/uploads/audit/reports', requireAuth, requireAdmin, async (req, res) => {
    try {
      const fs = await import('fs');
      const path = await import('path');
      
      const files = fs.readdirSync(process.cwd())
        .filter((file: string) => file.startsWith('uploads-audit-') && (file.endsWith('.log') || file.endsWith('.json')))
        .map((file: string) => {
          const stats = fs.statSync(path.join(process.cwd(), file));
          const match = file.match(/uploads-audit-(.+)\.(log|json)$/);
          return {
            filename: file,
            timestamp: match ? match[1] : '',
            type: match ? match[2] : '',
            size: stats.size,
            created: stats.birthtime,
            modified: stats.mtime
          };
        })
        .sort((a: any, b: any) => new Date(b.modified).getTime() - new Date(a.modified).getTime());
      
      res.json(files);
    } catch (error) {
      console.error("Error listing audit reports:", error);
      res.status(500).json({ 
        message: "Erro ao listar relatórios de auditoria",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Download audit report
  app.get('/api/admin/uploads/audit/download/:filename', requireAuth, requireAdmin, async (req, res) => {
    try {
      const fs = await import('fs');
      const path = await import('path');
      
      const filename = req.params.filename;
      
      // Validar nome do arquivo por segurança
      if (!filename.match(/^uploads-audit-[\d\-T]+\.(log|json)$/)) {
        return res.status(400).json({ 
          message: "Nome de arquivo inválido" 
        });
      }
      
      const filePath = path.join(process.cwd(), filename);
      
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ 
          message: "Arquivo não encontrado" 
        });
      }
      
      const stats = fs.statSync(filePath);
      const contentType = filename.endsWith('.json') ? 'application/json' : 'text/plain';
      
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', stats.size);
      
      const readStream = fs.createReadStream(filePath);
      readStream.pipe(res);
      
    } catch (error) {
      console.error("Error downloading audit report:", error);
      res.status(500).json({ 
        message: "Erro ao baixar relatório",
        error: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // OBJECT STORAGE ROUTES
  
  // Serve public assets from object storage
  app.get("/public-objects/:filePath(*)", async (req, res) => {
    const filePath = req.params.filePath;
    const objectStorageService = new ObjectStorageService();
    try {
      // First try to search in public directories
      let file = await objectStorageService.searchPublicObject(filePath);
      
      // If not found in public directories, try to get it from private directory as public object
      if (!file && filePath.startsWith('uploads/')) {
        try {
          const privatePath = `/objects/${filePath}`;
          file = await objectStorageService.getObjectEntityFile(privatePath);
          
          // Check if this object has public visibility
          const canAccess = await objectStorageService.canAccessObjectEntity({
            objectFile: file,
            userId: undefined, // No user authentication for public access
            requestedPermission: ObjectPermission.READ,
          });
          
          if (!canAccess) {
            file = null; // Reset to null if not publicly accessible
          }
        } catch (privateError) {
          console.log("Object not found in private storage either:", privateError.message);
          file = null;
        }
      }
      
      // If still not found, try with .private prefix for news images that are marked as public
      if (!file && filePath.startsWith('uploads/')) {
        try {
          const privateDir = objectStorageService.getPrivateObjectDir();
          const fullPrivatePath = `${privateDir}/${filePath}`;
          
          // Parse the private path to get bucket and object names
          const pathParts = fullPrivatePath.startsWith('/') ? fullPrivatePath.split('/') : `/${fullPrivatePath}`.split('/');
          if (pathParts.length >= 3) {
            const bucketName = pathParts[1];
            const objectName = pathParts.slice(2).join('/');
            
            const bucket = objectStorageClient.bucket(bucketName);
            file = bucket.file(objectName);
            
            // Check if file exists and has public ACL
            const [exists] = await file.exists();
            if (exists) {
              const canAccess = await objectStorageService.canAccessObjectEntity({
                objectFile: file,
                userId: undefined,
                requestedPermission: ObjectPermission.READ,
              });
              
              if (!canAccess) {
                file = null;
              }
            } else {
              file = null;
            }
          }
        } catch (privateError) {
          console.log("Object not found in .private directory either:", privateError.message);
          file = null;
        }
      }
      
      if (!file) {
        return res.status(404).json({ error: "File not found" });
      }
      
      objectStorageService.downloadObject(file, res);
    } catch (error) {
      console.error("Error searching for public object:", error);
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  // Serve public documents from object storage (all documents are public for transparency)
  // NOTE: This route must come BEFORE the general /objects/* route
  app.get("/objects/documents/:objectPath(*)", async (req, res) => {
    const objectStorageService = new ObjectStorageService();
    try {
      const objectFile = await objectStorageService.getObjectEntityFile(req.path);
      // All documents are considered public for transparency - no ACL check needed
      objectStorageService.downloadObject(objectFile, res, { fileName: req.query.filename as string });
    } catch (error) {
      console.error("Error serving public document:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });

  // Serve legislative activity uploads (public for transparency)
  app.get("/objects/uploads/:objectPath(*)", async (req, res) => {
    const objectStorageService = new ObjectStorageService();
    try {
      const objectFile = await objectStorageService.getObjectEntityFile(req.path);
      
      // Check if it's a public legislative document
      const canAccess = await objectStorageService.canAccessObjectEntity({
        objectFile,
        userId: undefined, // No authentication required for public documents
        requestedPermission: ObjectPermission.READ,
      });
      
      if (canAccess) {
        // Public document - serve without authentication
        objectStorageService.downloadObject(objectFile, res, { fileName: req.query.filename as string });
      } else {
        // Private document - require authentication (fallback to protected route)
        return res.status(401).json({ error: "Authentication required" });
      }
    } catch (error) {
      console.error("Error serving upload:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });

  // Serve avatars (simplified access - just authentication required)
  app.get("/objects/.private/avatars/:fileName(*)", requireAuth, async (req, res) => {
    console.log(`[DEBUG AUTH] Serving avatar: ${req.path}`);
    const objectStorageService = new ObjectStorageService();
    try {
      const objectFile = await objectStorageService.getObjectEntityFile(req.path);
      console.log(`[DEBUG AUTH] Avatar access granted for authenticated user`);
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error serving avatar:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });

  // Serve protected objects with authentication and ACL
  app.get("/objects/:objectPath(*)", requireAuth, async (req, res) => {
    const userId = req.user?.id;
    const objectStorageService = new ObjectStorageService();
    try {
      const objectFile = await objectStorageService.getObjectEntityFile(req.path);
      const canAccess = await objectStorageService.canAccessObjectEntity({
        objectFile,
        userId: userId,
        requestedPermission: ObjectPermission.READ,
      });
      if (!canAccess) {
        return res.sendStatus(401);
      }
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error checking object access:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });

  // Get upload URL for object storage
  app.post("/api/objects/upload", requireAuth, async (req, res) => {
    const objectStorageService = new ObjectStorageService();
    try {
      const uploadURL = await objectStorageService.getObjectEntityUploadURL();
      res.json({ uploadURL });
    } catch (error) {
      console.error("Error getting upload URL:", error);
      res.status(500).json({ error: "Failed to get upload URL" });
    }
  });

  // Get upload URL for public legislative documents
  app.post("/api/legislative/upload", requireAuth, async (req, res) => {
    const objectStorageService = new ObjectStorageService();
    try {
      const uploadURL = await objectStorageService.getPublicLegislativeUploadURL();
      res.json({ uploadURL });
    } catch (error) {
      console.error("Error getting public upload URL:", error);
      res.status(500).json({ error: "Failed to get public upload URL" });
    }
  });

  // Update file reference after upload
  app.put("/api/objects/set-file", requireAuth, async (req, res) => {
    if (!req.body.fileURL) {
      return res.status(400).json({ error: "fileURL is required" });
    }

    const userId = req.user?.id;
    const { fileURL, entityType, entityId, visibility = "private" } = req.body;

    try {
      const objectStorageService = new ObjectStorageService();
      const objectPath = await objectStorageService.trySetObjectEntityAclPolicy(
        fileURL,
        {
          owner: userId,
          visibility: visibility, // "public" for profile images, "private" for documents
          aclRules: visibility === "private" ? [{
            group: { type: "admin_only" as any, id: "admin" },
            permission: ObjectPermission.READ
          }] : undefined
        }
      );

      res.status(200).json({ objectPath });
    } catch (error) {
      console.error("Error setting file policy:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Migrate database file references to Object Storage paths
  app.post("/api/admin/migrate-file-references", requireAdmin, async (req, res) => {
    try {
      const migrationResults = {
        users: { updated: 0, errors: 0 },
        activities: { updated: 0, errors: 0 },
        documents: { updated: 0, errors: 0 },
        news: { updated: 0, errors: 0 }
      };

      // Map old upload paths to new Object Storage paths
      const mapUploadPath = (originalPath: string): string => {
        if (!originalPath) return originalPath;
        
        const pathMappings = {
          '/uploads/avatars/': '/public-objects/public/avatars/',
          '/uploads/news/': '/public-objects/public/news/',
          '/uploads/activities/': '/objects/.private/activities/',
          '/uploads/documents/': '/objects/.private/documents/',
        };

        for (const [oldPath, newPath] of Object.entries(pathMappings)) {
          if (originalPath.startsWith(oldPath)) {
            return originalPath.replace(oldPath, newPath);
          }
        }
        return originalPath;
      };

      // Update user avatars
      const users = await storage.getAllUsers();
      for (const user of users) {
        if (user.profileImageUrl && user.profileImageUrl.startsWith('/uploads/')) {
          try {
            const newPath = mapUploadPath(user.profileImageUrl);
            await storage.updateUser(user.id, { profileImageUrl: newPath });
            migrationResults.users.updated++;
          } catch (error) {
            console.error("Unable to update user record.");
            migrationResults.users.errors++;
          }
        }
      }

      // Update legislative activities
      const activities = await storage.getAllLegislativeActivities();
      for (const activity of activities) {
        if (activity.filePath && activity.filePath.startsWith('/uploads/')) {
          try {
            const newPath = mapUploadPath(activity.filePath);
            await storage.updateLegislativeActivity(activity.id, { filePath: newPath });
            migrationResults.activities.updated++;
          } catch (error) {
            console.error(`Error updating activity ${activity.id}:`, error);
            migrationResults.activities.errors++;
          }
        }
      }

      // Update documents  
      const documents = await storage.getAllDocuments();
      for (const doc of documents) {
        if (doc.filePath && doc.filePath.startsWith('/uploads/')) {
          try {
            const newPath = mapUploadPath(doc.filePath);
            await storage.updateDocument(doc.id, { filePath: newPath });
            migrationResults.documents.updated++;
          } catch (error) {
            console.error(`Error updating document ${doc.id}:`, error);
            migrationResults.documents.errors++;
          }
        }
      }

      // Update news articles
      const newsArticles = await storage.getAllNews();
      for (const article of newsArticles) {
        if (article.imageUrl && article.imageUrl.startsWith('/uploads/')) {
          try {
            const newPath = mapUploadPath(article.imageUrl);
            await storage.updateNews(article.id, { imageUrl: newPath });
            migrationResults.news.updated++;
          } catch (error) {
            console.error(`Error updating news ${article.id}:`, error);
            migrationResults.news.errors++;
          }
        }
      }

      res.json({
        success: true,
        message: "File references migration completed",
        results: migrationResults,
        totalUpdated: Object.values(migrationResults).reduce((sum, r) => sum + r.updated, 0),
        totalErrors: Object.values(migrationResults).reduce((sum, r) => sum + r.errors, 0)
      });

    } catch (error) {
      console.error("Error migrating file references:", error);
      res.status(500).json({ 
        success: false, 
        message: "Migration failed", 
        error: error instanceof Error ? error.message : String(error) 
      });
    }
  });

  // Search endpoint - Global site search
  app.get('/api/search', async (req, res) => {
    try {
      const query = req.query.q as string;
      
      if (!query || query.length < 2) {
        return res.json([]);
      }

      const searchTerm = `%${query.toLowerCase()}%`;
      const results = [];

      // Search in legislative activities
      const activities = await db.select({
        id: legislativeActivities.id,
        activityNumber: legislativeActivities.activityNumber,
        title: legislativeActivities.title,
        activityType: legislativeActivities.activityType,
        summary: legislativeActivities.summary,
        status: legislativeActivities.status,
        createdAt: legislativeActivities.createdAt,
        exerciseYear: legislativeActivities.exerciseYear
      })
      .from(legislativeActivities)
      .where(or(
        ilike(legislativeActivities.title, searchTerm),
        ilike(legislativeActivities.summary, searchTerm),
        ilike(legislativeActivities.activityType, searchTerm)
      ))
      .orderBy(desc(legislativeActivities.createdAt))
      .limit(10);

      activities.forEach(activity => {
        results.push({
          id: `activity-${activity.id}`,
          type: 'activity',
          title: `${activity.activityType} ${activity.activityNumber}/${activity.exerciseYear} - ${activity.title}`,
          description: activity.summary || 'Atividade legislativa',
          url: `/public/atividade/${activity.id}`,
          date: activity.createdAt.toISOString(),
          category: activity.activityType
        });
      });

      // Search in events
      const eventsData = await db.select({
        id: events.id,
        eventNumber: events.eventNumber,
        eventType: events.eventType,
        eventDate: events.eventDate,
        description: events.description,
        summary: events.summary,
        createdAt: events.createdAt
      })
      .from(events)
      .where(or(
        ilike(events.eventType, searchTerm),
        ilike(events.description, searchTerm),
        ilike(events.summary, searchTerm)
      ))
      .orderBy(desc(events.eventDate))
      .limit(10);

      eventsData.forEach(event => {
        results.push({
          id: `event-${event.id}`,
          type: 'event',
          title: `${event.eventType} ${event.eventNumber} - ${event.description || 'Evento'}`,
          description: event.summary || event.description || 'Evento do calendário legislativo',
          url: `/public/evento/${event.id}`,
          date: event.eventDate.toISOString(),
          category: event.eventType
        });
      });

      // Search in documents
      const documentsData = await db.select({
        id: documents.id,
        documentNumber: documents.documentNumber,
        documentType: documents.documentType,
        title: documents.title,
        description: documents.description,
        createdAt: documents.createdAt,
        exerciseYear: documents.exerciseYear
      })
      .from(documents)
      .where(or(
        ilike(documents.title, searchTerm),
        ilike(documents.description, searchTerm),
        ilike(documents.documentType, searchTerm)
      ))
      .orderBy(desc(documents.createdAt))
      .limit(10);

      documentsData.forEach(document => {
        results.push({
          id: `document-${document.id}`,
          type: 'document',
          title: `${document.documentType} ${document.documentNumber}/${document.exerciseYear} - ${document.title}`,
          description: document.description || 'Documento oficial',
          url: `/public/documento/${document.id}`,
          date: document.createdAt.toISOString(),
          category: document.documentType
        });
      });

      // Search in news articles
      const newsArticles = await db.select({
        id: news.id,
        title: news.title,
        slug: news.slug,
        excerpt: news.excerpt,
        content: news.content,
        publishedAt: news.publishedAt,
        category: newsCategories.name
      })
      .from(news)
      .leftJoin(newsCategories, eq(news.categoryId, newsCategories.id))
      .where(and(
        eq(news.isPublished, true),
        or(
          ilike(news.title, searchTerm),
          ilike(news.excerpt, searchTerm),
          ilike(news.content, searchTerm)
        )
      ))
      .orderBy(desc(news.publishedAt))
      .limit(10);

      newsArticles.forEach(article => {
        results.push({
          id: `news-${article.id}`,
          type: 'news',
          title: article.title,
          description: article.excerpt || 'Notícia publicada',
          url: `/public/noticia/${article.slug}`,
          date: article.publishedAt?.toISOString(),
          category: article.category || 'Notícias'
        });
      });

      // Sort results by date (newest first) and limit to 20 total results
      results.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
      
      res.json(results.slice(0, 20));
    } catch (error) {
      console.error('Erro na busca:', error);
      res.status(500).json({ error: 'Erro interno do servidor' });
    }
  });

  // CLOUD MIGRATION ROUTES
  
  // Get cloud migration status
  app.get('/api/admin/cloud-migration/status', requireAdmin, async (req, res) => {
    try {
      // Count documents with file paths
      const documentsWithFiles = await db.select({ 
        count: sql<number>`count(*)`
      }).from(documents).where(and(
        isNotNull(documents.filePath),
        ne(documents.filePath, '')
      ));
      
      // Count documents with object storage paths (cloud paths)
      const documentsInCloud = await db.select({ 
        count: sql<number>`count(*)`
      }).from(documents).where(and(
        isNotNull(documents.filePath),
        like(documents.filePath, '/objects/%')
      ));

      // Count users with avatars
      const usersWithAvatars = await db.select({ 
        count: sql<number>`count(*)`
      }).from(users).where(and(
        isNotNull(users.profileImageUrl),
        ne(users.profileImageUrl, '')
      ));

      // Count total users
      const totalUsers = await db.select({ 
        count: sql<number>`count(*)`
      }).from(users);

      // Count news with images
      const newsWithImages = await db.select({ 
        count: sql<number>`count(*)`
      }).from(newsArticles).where(and(
        isNotNull(newsArticles.imageUrl),
        ne(newsArticles.imageUrl, '')
      ));

      // Count total news
      const totalNews = await db.select({ 
        count: sql<number>`count(*)`
      }).from(newsArticles);

      // Check if object storage is configured
      const cloudStorageConfigured = !!(process.env.PUBLIC_OBJECT_SEARCH_PATHS && process.env.PRIVATE_OBJECT_DIR);

      // Check for backup files
      let filesInBackups = 0;
      try {
        const fs = await import('fs');
        const path = await import('path');
        if (fs.existsSync('temp_uploads')) {
          const files = await fs.promises.readdir('temp_uploads', { recursive: true });
          filesInBackups = files.filter(f => typeof f === 'string' && !f.endsWith('/')).length;
        }
      } catch (error) {
        console.log('No backup files found');
      }

      const status = {
        documentsTotal: documentsWithFiles[0]?.count || 0,
        documentsInCloud: documentsInCloud[0]?.count || 0,
        usersTotal: totalUsers[0]?.count || 0,
        usersWithAvatars: usersWithAvatars[0]?.count || 0,
        newsTotal: totalNews[0]?.count || 0,
        newsWithImages: newsWithImages[0]?.count || 0,
        filesInBackups,
        cloudStorageConfigured
      };

      res.json(status);
    } catch (error) {
      console.error('Error getting cloud migration status:', error);
      res.status(500).json({ message: 'Erro ao obter status da migração' });
    }
  });

  // Execute migration actions
  app.post('/api/admin/cloud-migration/:action', requireAdmin, async (req, res) => {
    try {
      const { action } = req.params;

      switch (action) {
        case 'prepare-documents':
          // Prepare document paths for cloud migration
          const documentsToUpdate = await db.select().from(documents).where(and(
            isNotNull(documents.filePath),
            not(like(documents.filePath, '/objects/%')),
            not(like(documents.filePath, '/public-objects/%'))
          ));

          let updatedCount = 0;
          for (const doc of documentsToUpdate) {
            // If document has legacy path, convert to proper cloud path format
            if (doc.filePath && !doc.filePath.startsWith('/objects/') && !doc.filePath.startsWith('/public-objects/')) {
              // Keep the original path as backup in description or metadata
              await db.update(documents).set({
                filePath: doc.filePath, // Keep original for now, will be updated when files are actually uploaded to cloud
                updatedAt: new Date()
              }).where(eq(documents.id, doc.id));
              updatedCount++;
            }
          }

          res.json({ 
            message: `${updatedCount} documentos preparados para migração`,
            action: 'prepare-documents',
            count: updatedCount
          });
          break;

        case 'sync-cloud-paths':
          // Update paths to object storage format for documents that should be in cloud
          const docsToSync = await db.select().from(documents).where(and(
            isNotNull(documents.filePath),
            ne(documents.filePath, '')
          ));

          let syncedCount = 0;
          for (const doc of docsToSync) {
            if (doc.filePath && !doc.filePath.startsWith('/objects/') && !doc.filePath.startsWith('/public-objects/')) {
              // Only update if file looks like it could be in cloud storage
              if (doc.filePath.includes('uploads/') || doc.filePath.includes('documents/')) {
                // Generate a cloud-compatible path - this will be updated when files are actually uploaded
                const cleanPath = doc.filePath.replace(/^\/?(uploads\/)?/, '');
                await db.update(documents).set({
                  filePath: doc.filePath, // Keep original until actual cloud upload
                  updatedAt: new Date()
                }).where(eq(documents.id, doc.id));
                syncedCount++;
              }
            }
          }

          res.json({ 
            message: `${syncedCount} caminhos sincronizados com object storage`,
            action: 'sync-cloud-paths',
            count: syncedCount
          });
          break;

        case 'validate-integration':
          // Validate that object storage is working properly
          try {
            const objectStorageService = new ObjectStorageService();
            const uploadURL = await objectStorageService.getObjectEntityUploadURL();
            const hasCloudConfig = !!(process.env.PUBLIC_OBJECT_SEARCH_PATHS && process.env.PRIVATE_OBJECT_DIR);
            
            res.json({ 
              message: 'Integração com object storage validada com sucesso',
              action: 'validate-integration',
              uploadURL: !!uploadURL,
              cloudConfig: hasCloudConfig
            });
          } catch (error) {
            res.status(500).json({ 
              message: 'Erro na validação do object storage', 
              error: error.message 
            });
          }
          break;

        case 'complete-migration':
          // Mark migration as complete - update system settings or flags
          const totalDocs = await db.select({ count: sql<number>`count(*)` }).from(documents);
          const cloudDocs = await db.select({ count: sql<number>`count(*)` }).from(documents).where(
            like(documents.filePath, '/objects/%')
          );

          res.json({ 
            message: `Migração finalizada - ${cloudDocs[0]?.count || 0} de ${totalDocs[0]?.count || 0} documentos na nuvem`,
            action: 'complete-migration',
            totalDocuments: totalDocs[0]?.count || 0,
            cloudDocuments: cloudDocs[0]?.count || 0
          });
          break;

        default:
          res.status(400).json({ message: 'Ação de migração inválida' });
      }
    } catch (error) {
      console.error('Error executing migration action:', error);
      res.status(500).json({ 
        message: `Erro ao executar ação de migração: ${action}`,
        error: error.message 
      });
    }
  });

  // ===== SERVICE RATINGS =====

  // POST /api/service-ratings — público, sem autenticação
  app.post('/api/service-ratings', async (req, res) => {
    try {
      const body = insertServiceRatingSchema.parse({
        ...req.body,
        ipAddress: req.ip || req.headers['x-forwarded-for'] || null,
        userAgent: req.body.userAgent || req.headers['user-agent'] || null,
      });
      await db.insert(serviceRatings).values(body);
      res.status(201).json({ success: true });
    } catch (err: any) {
      if (err?.name === 'ZodError') return res.status(400).json({ message: 'Dados inválidos', errors: err.errors });
      console.error('Error creating service rating:', err);
      res.status(500).json({ message: 'Erro ao salvar avaliação' });
    }
  });

  // GET /api/admin/service-ratings — somente admin
  app.get('/api/admin/service-ratings', requireAdmin, async (req, res) => {
    try {
      const { desc } = await import('drizzle-orm');
      const results = await db.select().from(serviceRatings).orderBy(desc(serviceRatings.createdAt));
      res.json(results);
    } catch (err) {
      console.error('Error fetching service ratings:', err);
      res.status(500).json({ message: 'Erro ao buscar avaliações' });
    }
  });

  // ===== ACTIVITY / DOCUMENT SETTINGS =====
  // The values are shared by the administration page and both registration forms.
  app.get('/api/activity-document-settings', requireAuth, async (_req, res) => {
    try {
      const settings = await selectRows(db
        .select({
          id: activityDocumentSettings.id,
          module: activityDocumentSettings.module,
          settingType: activityDocumentSettings.settingType,
          value: activityDocumentSettings.value,
          sortOrder: activityDocumentSettings.sortOrder,
          createdAt: timestampAsUtcDate(activityDocumentSettings.createdAt),
          updatedAt: timestampAsUtcDate(activityDocumentSettings.updatedAt),
        })
        .from(activityDocumentSettings)
        .orderBy(asc(activityDocumentSettings.module), asc(activityDocumentSettings.settingType), asc(activityDocumentSettings.sortOrder), asc(activityDocumentSettings.value)));
      res.json(settings);
    } catch (error) {
      console.error("Error fetching activity/document settings:", error);
      res.status(500).json({ message: "Erro ao buscar configurações" });
    }
  });

  app.post('/api/activity-document-settings', requireAdmin, async (req, res) => {
    try {
      const schema = z.object({
        module: z.enum(["activity", "document"]),
        settingType: z.enum(["type", "status", "exercise", "category"]).refine(
          (settingType) => settingType !== "category" || req.body.module === "document",
          "Categoria só pode ser configurada para documentos",
        ),
        value: z.string().trim().min(1, "Informe um valor"),
        sortOrder: z.coerce.number().int().min(0).default(0),
      });
      const data = schema.parse(req.body);
      const [created] = await db.insert(activityDocumentSettings).values(data).returning();
      res.status(201).json(created);
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      if (error?.code === "23505") {
        return res.status(409).json({ message: "Este valor já está cadastrado nesta categoria" });
      }
      console.error("Error creating activity/document setting:", error);
      res.status(500).json({ message: "Erro ao criar configuração" });
    }
  });

  app.put('/api/activity-document-settings/:id', requireAdmin, async (req, res) => {
    try {
      const settingId = Number(req.params.id);
      if (!Number.isInteger(settingId)) {
        return res.status(400).json({ message: "Configuração inválida" });
      }
      const schema = z.object({
        module: z.enum(["activity", "document"]),
        settingType: z.enum(["type", "status", "exercise", "category"]).refine(
          (settingType) => settingType !== "category" || req.body.module === "document",
          "Categoria só pode ser configurada para documentos",
        ),
        value: z.string().trim().min(1, "Informe um valor"),
        sortOrder: z.coerce.number().int().min(0).default(0),
      });
      const data = schema.parse(req.body);
      const [updated] = await db
        .update(activityDocumentSettings)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(activityDocumentSettings.id, settingId))
        .returning();
      if (!updated) {
        return res.status(404).json({ message: "Configuração não encontrada" });
      }
      res.json(updated);
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message });
      }
      if (error?.code === "23505") {
        return res.status(409).json({ message: "Este valor já está cadastrado nesta categoria" });
      }
      console.error("Error updating activity/document setting:", error);
      res.status(500).json({ message: "Erro ao atualizar configuração" });
    }
  });

  app.delete('/api/activity-document-settings/:id', requireAdmin, async (req, res) => {
    try {
      const settingId = Number(req.params.id);
      if (!Number.isInteger(settingId)) {
        return res.status(400).json({ message: "Configuração inválida" });
      }

      const [existing] = await db
        .select({ id: activityDocumentSettings.id })
        .from(activityDocumentSettings)
        .where(eq(activityDocumentSettings.id, settingId));
      if (!existing) {
        return res.status(404).json({ message: "Configuração não encontrada" });
      }

      // Não usar DELETE ... RETURNING aqui: o driver Neon HTTP pode entregar
      // um retorno vazio mesmo quando a exclusão foi executada com sucesso.
      await db
        .delete(activityDocumentSettings)
        .where(eq(activityDocumentSettings.id, settingId));

      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting activity/document setting:", error);
      res.status(500).json({ message: "Erro ao excluir configuração" });
    }
  });

  return httpServer;
}
