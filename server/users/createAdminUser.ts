import type { Request, Response } from "express";
import type { User } from "../../shared/schema";
import { adminUserCreateSchema, normalizeAdminUserData } from "../../shared/adminUserValidation";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { ZodError } from "zod";

type Dependencies = {
  storage: {
    getUserByEmail(email: string): Promise<User | undefined>;
    getAllUsers(): Promise<User[]>;
    createUser(data: Partial<User>): Promise<User>;
  };
  sendAccountCreatedEmail(user: User, baseUrl: string, password?: string): Promise<boolean>;
};

// The caller must keep the existing administrator-only middleware.
export function createAdminUserHandler({ storage, sendAccountCreatedEmail }: Dependencies) {
  return async (req: Request, res: Response) => {
    try {
      const input = adminUserCreateSchema.parse(req.body);
      if (input.email && await storage.getUserByEmail(input.email))
        return res.status(400).json({ message: "Já existe um usuário com este email" });
      if (input.cpf && (await storage.getAllUsers()).some(user => user.cpf === input.cpf))
        return res.status(400).json({ message: "Já existe um usuário com este CPF" });
      const user = await storage.createUser({
        ...normalizeAdminUserData(input),
        // Absence must be explicit, including requests that omit these fields.
        email: input.email || null,
        cpf: input.cpf || null,
        id: randomUUID(),
        password: await bcrypt.hash(input.password, 10),
        emailVerified: false,
      });
      if (user.email) {
        const protocol = req.headers["x-forwarded-proto"] || req.protocol;
        await sendAccountCreatedEmail(user, `${protocol}://${req.headers.host || ""}`, input.password);
      }
      const { password: _password, verificationToken: _token, ...safeUser } = user;
      return res.status(201).json(safeUser);
    } catch (error) {
      if (error instanceof ZodError)
        return res.status(400).json({ message: error.errors[0].message });
      if ((error as { code?: string })?.code === "23505")
        return res.status(409).json({ message: "Já existe um usuário com este e-mail ou CPF." });
      console.error("Erro ao criar usuário:", error instanceof Error ? error.name : "erro desconhecido");
      return res.status(500).json({ message: "Erro ao criar usuário" });
    }
  };
}
