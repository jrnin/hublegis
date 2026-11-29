import { Request, Response, NextFunction } from "express";
import { storage } from "./storage";
import multer, { MulterError } from "multer";
import path from "path";
import crypto from "crypto";
import fs from "fs";
import {
  canManageAdministeredResources,
  loadActiveLocalUser,
} from "./localAuthPolicy";
import { canUseSessionAgendaPermission, permissionForSessionAgendaTransition, type SessionAgendaPermission } from "../shared/sessionAgendas";
import { readSessionAgendaPermissions } from "./sessionAgendas/permissions";
import { MAX_LEGISLATIVE_FILE_BYTES } from "@shared/legislativeFileLimits";

// Ensure upload directory exists
const uploadDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure storage for documents with organized directories
const storage_config = multer.diskStorage({
  destination: function (req, file, cb) {
    // Determine subdirectory based on the route or file type
    let subDir = '';

    // Check the request path to determine the type
    if (req.path.includes('/activities')) {
      subDir = 'activities';
    } else if (req.path.includes('/documents')) {
      subDir = 'documents';
    } else if (req.path.includes('/events')) {
      subDir = 'events';
    } else {
      subDir = 'general';
    }

    const targetDir = path.join(uploadDir, subDir);

    // Create directory if it doesn't exist
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    cb(null, targetDir);
  },
  filename: function (req, file, cb) {
    // Generate unique filename with complete date/time and hash
    const now = new Date();
    const dateTime = now.getFullYear().toString() +
      (now.getMonth() + 1).toString().padStart(2, '0') +
      now.getDate().toString().padStart(2, '0') +
      now.getHours().toString().padStart(2, '0') +
      now.getMinutes().toString().padStart(2, '0') +
      now.getSeconds().toString().padStart(2, '0') +
      now.getMilliseconds().toString().padStart(3, '0');
    const hash = crypto.randomBytes(8).toString("hex");
    const ext = path.extname(file.originalname);
    cb(null, `${dateTime}-${hash}${ext}`);
  },
});

// Ensure avatar directory exists
const avatarDir = path.join(process.cwd(), "uploads", "avatars");
if (!fs.existsSync(avatarDir)) {
  fs.mkdirSync(avatarDir, { recursive: true });
}

// Ensure news directory exists
const newsDir = path.join(process.cwd(), "uploads", "news");
if (!fs.existsSync(newsDir)) {
  fs.mkdirSync(newsDir, { recursive: true });
}

// Configure avatar storage
const avatarStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, avatarDir);
  },
  filename: function (req, file, cb) {
    // Generate unique filename with complete date/time and hash
    const now = new Date();
    const dateTime = now.getFullYear().toString() +
      (now.getMonth() + 1).toString().padStart(2, '0') +
      now.getDate().toString().padStart(2, '0') +
      now.getHours().toString().padStart(2, '0') +
      now.getMinutes().toString().padStart(2, '0') +
      now.getSeconds().toString().padStart(2, '0') +
      now.getMilliseconds().toString().padStart(3, '0');
    const hash = crypto.randomBytes(8).toString("hex");
    const ext = path.extname(file.originalname);
    cb(null, `avatar-${dateTime}-${hash}${ext}`);
  },
});

// Configure news storage
const newsStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, newsDir);
  },
  filename: function (req, file, cb) {
    // Generate unique filename with complete date/time and hash
    const now = new Date();
    const dateTime = now.getFullYear().toString() +
      (now.getMonth() + 1).toString().padStart(2, '0') +
      now.getDate().toString().padStart(2, '0') +
      now.getHours().toString().padStart(2, '0') +
      now.getMinutes().toString().padStart(2, '0') +
      now.getSeconds().toString().padStart(2, '0') +
      now.getMilliseconds().toString().padStart(3, '0');
    const hash = crypto.randomBytes(8).toString("hex");
    const ext = path.extname(file.originalname);
    cb(null, `news-${dateTime}-${hash}${ext}`);
  },
});

// Configure file filter for regular documents
const documentFileFilter = (req: Request, file: Express.Multer.File, cb: (error: Error | null, acceptFile?: boolean) => void) => {
  // Accept common document formats
  const allowedTypes = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain",
    "image/jpeg",
    "image/png",
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Formato de arquivo não suportado. Use PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, JPG ou PNG."));
  }
};

// Configure file filter for avatars
const avatarFileFilter = (req: Request, file: Express.Multer.File, cb: (error: Error | null, acceptFile?: boolean) => void) => {
  // Accept only image formats for avatars
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp"
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Formato de imagem não suportado. Use JPG, PNG, GIF ou WebP."));
  }
};

// Create multer upload instances
export const upload = multer({
  storage: storage_config,
  limits: {
    fileSize: 20 * 1024 * 1024, // 20MB max file size
  },
  fileFilter: documentFileFilter,
});

// Upload instance specifically for avatars
export const uploadAvatar = multer({
  storage: avatarStorage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max file size for avatars
  },
  fileFilter: avatarFileFilter,
});

// Upload instance specifically for news
export const uploadNews = multer({
  storage: newsStorage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max file size for news images
  },
  fileFilter: avatarFileFilter, // Use same filter as avatars (images only)
});

// Helper function to create organized storage based on context
const createOrganizedStorage = (baseSubDir: string) => {
  return multer.diskStorage({
    destination: function (req, file, cb) {
      // Create more specific subdirectories based on date and type
      const currentDate = new Date();
      const year = currentDate.getFullYear();
      const month = String(currentDate.getMonth() + 1).padStart(2, '0');

      const targetDir = path.join(uploadDir, baseSubDir, `${year}`, `${month}`);

      // Create directory if it doesn't exist
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      cb(null, targetDir);
    },
    filename: function (req, file, cb) {
      // Generate unique filename with complete date/time and hash
      const now = new Date();
      const dateTime = now.getFullYear().toString() +
        (now.getMonth() + 1).toString().padStart(2, '0') +
        now.getDate().toString().padStart(2, '0') +
        now.getHours().toString().padStart(2, '0') +
        now.getMinutes().toString().padStart(2, '0') +
        now.getSeconds().toString().padStart(2, '0') +
        now.getMilliseconds().toString().padStart(3, '0');
      const hash = crypto.randomBytes(8).toString("hex");
      const ext = path.extname(file.originalname);
      cb(null, `${dateTime}-${hash}${ext}`);
    },
  });
};

// Create specific upload instances for different contexts
export const uploadActivities = multer({
  storage: createOrganizedStorage('activities'),
  limits: { fileSize: MAX_LEGISLATIVE_FILE_BYTES },
  fileFilter: documentFileFilter,
});

export const uploadDocuments = multer({
  storage: createOrganizedStorage('documents'),
  limits: { fileSize: MAX_LEGISLATIVE_FILE_BYTES },
  fileFilter: documentFileFilter,
});

export const uploadEvents = multer({
  storage: createOrganizedStorage('events'),
  limits: { fileSize: 30 * 1024 * 1024 },
  fileFilter: documentFileFilter,
});

export const handleFileUpload = (fieldName: string = 'file') => {
  return upload.single(fieldName);
};

export const handleAvatarUpload = (fieldName: string = 'avatar') => {
  return uploadAvatar.single(fieldName);
};

export const handleNewsUpload = (fieldName: string = 'coverImage') => {
  return uploadNews.single(fieldName);
};

// Enhanced file upload handlers for specific contexts
export const handleActivityUpload = (fieldName: string = 'file') => {
  return uploadActivities.single(fieldName);
};

export const handleDocumentUpload = (fieldName: string = 'file') => {
  return uploadDocuments.single(fieldName);
};

export const handleEventUpload = (fieldName: string = 'file') => {
  return uploadEvents.single(fieldName);
};

/**
 * Middleware to check if the route is public and should bypass authentication
 */
export function isPublicRoute(req: Request): boolean {
  // Lista de rotas públicas que não precisam de autenticação
  const publicRoutes = [
    '/api/public/',        // Todas as rotas que começam com /api/public/
    '/api/verify-email',   // Rota de verificação de email
    '/api/login',          // Rotas de login
    '/api/auth/user'       // Rota para verificar usuário atual
  ];

  // Verifica se a URL atual é uma rota pública
  return publicRoutes.some(route => 
    route.endsWith('/') 
      ? req.path.startsWith(route) 
      : req.path === route || req.path.startsWith(route + '/')
  );
}

/**
 * Middleware to check if user is authenticated with custom session
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  // Se for uma rota pública, permitir acesso sem autenticação
  if (isPublicRoute(req)) {
    return next();
  }

  const passportAuthenticated = Boolean(req.isAuthenticated?.());
  const passportUser = req.user as any;
  const candidateUserId = passportAuthenticated
    ? passportUser?.localUserId
    : (req.session as any)?.userId;

  try {
    const user = await loadActiveLocalUser(
      candidateUserId,
      (id) => storage.getUser(id),
    );
    if (!user) {
      return res.status(401).json({
        message: "Você precisa de uma conta local ativa para acessar este recurso.",
      });
    }

    (req as any).userId = user.id;
    (req as any).authorizedUser = user;
    (req as any).authenticatedUser = user;

    if (passportAuthenticated) {
      Object.assign(passportUser, {
        id: user.id,
        localUserId: user.id,
        role: user.role,
        isActive: user.isActive,
        email: (user as any).email,
        name: (user as any).name,
        claims: { ...passportUser.claims, sub: user.id },
      });
    } else {
      (req as any).user = user;
    }

    return next();
  } catch {
    return res.status(500).json({ message: "Falha ao validar autorização." });
  }
}

/**
 * Middleware to check if user is an administrator
 */
export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  // Se for uma rota pública, permitir acesso sem autenticação
  if (isPublicRoute(req)) {
    return next();
  }

  const passportAuthenticated = Boolean(req.isAuthenticated?.());
  const passportUser = req.user as any;
  const userId = passportAuthenticated
    ? passportUser?.localUserId
    : (req.session as any)?.userId;

  if (!userId) {
    return res.status(401).json({ message: "Você precisa estar autenticado para acessar este recurso." });
  }

  try {
    const user = await loadActiveLocalUser(
      userId,
      (id) => storage.getUser(id),
    );

    if (!user) {
      return res.status(401).json({ message: "Você precisa de uma conta local ativa para acessar este recurso." });
    }
    if (!canManageAdministeredResources(user)) {
      return res.status(403).json({ message: "Acesso restrito. Apenas administradores podem realizar esta ação." });
    }

    (req as any).userId = user.id;
    (req as any).authorizedUser = user;
    (req as any).authenticatedUser = user;
    if (passportAuthenticated) {
      Object.assign(passportUser, {
        id: user.id,
        localUserId: user.id,
        role: user.role,
        isActive: user.isActive,
        email: (user as any).email,
        name: (user as any).name,
        claims: { ...passportUser.claims, sub: user.id },
      });
    } else {
      (req as any).user = user;
    }
    return next();
  } catch {
    return res.status(500).json({ message: "Erro ao verificar permissões do usuário." });
  }
}

export function requireSessionAgendaPermission(permission: SessionAgendaPermission) {
  return async function sessionAgendaPermission(req: Request, res: Response, next: NextFunction) {
    const user = (req as any).authorizedUser ?? (req as any).authenticatedUser;
    if (!user?.id || user.isActive !== true) {
      return res.status(401).json({ message: "Você precisa estar autenticado para acessar a gestão de pautas." });
    }
    try {
      const settings = await readSessionAgendaPermissions();
      if (!canUseSessionAgendaPermission(user.role, permission, settings)) {
        return res.status(403).json({ message: "Seu perfil não tem permissão para esta ação da pauta." });
      }
      return next();
    } catch (error) {
      console.error("Erro ao verificar permissões da gestão de pautas:", error);
      return res.status(500).json({ message: "Não foi possível verificar as permissões da pauta." });
    }
  };
}

export async function requireSessionAgendaAccess(req: Request, res: Response, next: NextFunction) {
  const user = (req as any).authorizedUser ?? (req as any).authenticatedUser;
  if (!user?.id || user.isActive !== true) {
    return res.status(401).json({ message: "Você precisa estar autenticado para acessar a gestão de pautas." });
  }
  try {
    const settings = await readSessionAgendaPermissions();
    const canAccess = (["prepareRoles", "reviewRoles", "publishRoles"] as const)
      .some((permission) => canUseSessionAgendaPermission(user.role, permission, settings));
    if (!canAccess) {
      return res.status(403).json({ message: "Seu perfil não tem acesso à gestão de pautas." });
    }
    return next();
  } catch (error) {
    console.error("Erro ao verificar permissões da gestão de pautas:", error);
    return res.status(500).json({ message: "Não foi possível verificar as permissões da pauta." });
  }
}

export async function requireSessionAgendaTransitionPermission(req: Request, res: Response, next: NextFunction) {
  const user = (req as any).authorizedUser ?? (req as any).authenticatedUser;
  if (!user?.id || user.isActive !== true) {
    return res.status(401).json({ message: "Você precisa estar autenticado para acessar a gestão de pautas." });
  }
  const action = (req.body as any)?.action;
  const permission: SessionAgendaPermission | null = permissionForSessionAgendaTransition(action);
  if (!permission) return next();
  try {
    const settings = await readSessionAgendaPermissions();
    if (!canUseSessionAgendaPermission(user.role, permission, settings)) {
      return res.status(403).json({ message: "Seu perfil não tem permissão para esta ação da pauta." });
    }
    return next();
  } catch (error) {
    console.error("Erro ao verificar permissões da gestão de pautas:", error);
    return res.status(500).json({ message: "Não foi possível verificar as permissões da pauta." });
  }
}

/**
 * Middleware to load the current user from the database
 */
export async function loadUser(req: Request, res: Response, next: NextFunction) {
  const userId = (req.session as any).userId;

  if (userId) {
    try {
      const user = await storage.getUser(userId);

      if (user) {
        // Store the user in res.locals for views and in req for API access
        res.locals.currentUser = user;
        (req as any).currentUser = user;
      }
    } catch (error) {
      console.error("Error loading user:", error);
    }
  }
  next();
}