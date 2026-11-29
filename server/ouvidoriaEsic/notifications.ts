import type { PublicDomain, PublicReceipt } from "@shared/ouvidoriaPublic";
import { sendEmail } from "../sendgrid";

export type ManifestationOpenedNotice = {
  to: string;
  domain: PublicDomain;
  receipt: PublicReceipt;
};

export type ManifestationStaffOpenedNotice = {
  domain: PublicDomain;
  receipt: PublicReceipt;
};

export type ManifestationStatusChangedNotice = {
  to: string;
  domain: PublicDomain;
  protocol: string;
  typeLabel: string;
  unitName: string;
  statusLabel: string;
  updatedAt: Date | string;
  publicNote?: string;
};

type TextEmail = { to: string; subject: string; text: string };
const MANIFESTATION_RESPONSIBLE_EMAIL = "esic@cmurania.sp.gov.br";

function serviceName(domain: PublicDomain): string {
  return domain === "ESIC" ? "e-SIC" : "Ouvidoria";
}

function cleanLine(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 240);
}

function formatDate(value: Date | string): string {
  const source = value instanceof Date
    ? value
    : new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`);
  if (!Number.isFinite(source.getTime())) return "Não informada";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(source);
}

export function buildManifestationOpenedEmail(notice: ManifestationOpenedNotice): TextEmail {
  const name = serviceName(notice.domain);
  const receipt = notice.receipt;
  const protocol = cleanLine(receipt.protocol);
  return {
    to: notice.to,
    subject: `Confirmação de abertura — ${name} — ${protocol}`,
    text: [
      `Sua manifestação foi registrada na ${name}.`,
      "",
      `Protocolo: ${protocol}`,
      `Tipo: ${cleanLine(receipt.typeLabel)}`,
      `Unidade responsável: ${cleanLine(receipt.unitName)}`,
      `Situação inicial: ${cleanLine(receipt.statusLabel)}`,
      `Data de abertura: ${formatDate(receipt.openedAt)}`,
      `Prazo informado: ${formatDate(receipt.currentDueAt)}`,
      "",
      "Para acompanhar, acesse a opção de consulta no portal e informe este protocolo.",
      "Esta mensagem foi enviada automaticamente.",
    ].join("\n"),
  };
}

export function buildManifestationStaffOpenedEmail(notice: ManifestationStaffOpenedNotice): TextEmail {
  const name = serviceName(notice.domain);
  const receipt = notice.receipt;
  const protocol = cleanLine(receipt.protocol);
  return {
    to: MANIFESTATION_RESPONSIBLE_EMAIL,
    subject: `Nova manifestação recebida — ${name} — ${protocol}`,
    text: [
      `Uma nova manifestação foi aberta no serviço ${name}.`,
      "",
      `Protocolo: ${protocol}`,
      `Tipo: ${cleanLine(receipt.typeLabel)}`,
      `Unidade responsável: ${cleanLine(receipt.unitName)}`,
      `Situação inicial: ${cleanLine(receipt.statusLabel)}`,
      `Data de abertura: ${formatDate(receipt.openedAt)}`,
      `Prazo informado: ${formatDate(receipt.currentDueAt)}`,
      "",
      "Acesse o painel interno para iniciar o atendimento.",
      "Esta mensagem foi enviada automaticamente.",
    ].join("\n"),
  };
}

export function buildManifestationStatusChangedEmail(
  notice: ManifestationStatusChangedNotice,
): TextEmail {
  const name = serviceName(notice.domain);
  const protocol = cleanLine(notice.protocol);
  const publicNote = notice.publicNote ? cleanLine(notice.publicNote) : "";
  return {
    to: notice.to,
    subject: `Atualização da manifestação — ${name} — ${protocol}`,
    text: [
      `O andamento da sua manifestação na ${name} foi atualizado.`,
      "",
      `Protocolo: ${protocol}`,
      `Tipo: ${cleanLine(notice.typeLabel)}`,
      `Unidade responsável: ${cleanLine(notice.unitName)}`,
      `Nova situação: ${cleanLine(notice.statusLabel)}`,
      `Data da atualização: ${formatDate(notice.updatedAt)}`,
      ...(publicNote ? ["", `Informação ao cidadão: ${publicNote}`] : []),
      "",
      "Para acompanhar, acesse a opção de consulta no portal e informe este protocolo.",
      "Esta mensagem foi enviada automaticamente.",
    ].join("\n"),
  };
}

export function sendManifestationOpenedEmail(notice: ManifestationOpenedNotice): Promise<boolean> {
  return sendEmail(buildManifestationOpenedEmail(notice));
}

export function sendManifestationStaffOpenedEmail(notice: ManifestationStaffOpenedNotice): Promise<boolean> {
  return sendEmail(buildManifestationStaffOpenedEmail(notice));
}

export function sendManifestationStatusChangedEmail(
  notice: ManifestationStatusChangedNotice,
): Promise<boolean> {
  return sendEmail(buildManifestationStatusChangedEmail(notice));
}