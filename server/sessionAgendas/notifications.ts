import { sendEmail } from "../sendgrid";
import { simulated } from "../environment/policy";

export type AgendaNotificationSql = (query: string, params?: unknown[]) => Promise<any[]>;
type AgendaEmailSender = (message: {
  to: string;
  from: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey: string;
}) => Promise<boolean>;

const emailSender: AgendaEmailSender = (message) => sendEmail(message);
const defaultPublicAppUrl = "https://cmurania.sp.gov.br";
const maxAttempts = 8;
const retryAfterMinutes = [1, 5, 15, 60, 180, 360, 720];

function parseRows(value: unknown): any[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed;
  }
  throw new Error("A consulta de notificações retornou dados inválidos.");
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

export class SessionAgendaNotifications {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly sql: AgendaNotificationSql,
    private readonly send: AgendaEmailSender = emailSender,
    private readonly env: NodeJS.ProcessEnv = process.env,
    private readonly simulate: () => boolean = simulated,
  ) {}

  async listForUser(userId: string) {
    const rows = await this.sql(`
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', n.id::text,
        'type', n.type,
        'message', n.message,
        'timestamp', n.created_at::text,
        'read', n.read_at IS NOT NULL,
        'link', n.link_path,
        'agenda', jsonb_build_object(
          'eventId', e.id,
          'eventTitle', e.category || ' nº ' || e.event_number::text,
          'eventDate', e.event_date::date::text
        )
      ) ORDER BY n.created_at DESC, n.id DESC), '[]'::jsonb) AS records
      FROM session_agenda_notifications n
      JOIN events e ON e.id = n.event_id
      WHERE n.recipient_user_id = $1::varchar
    `, [userId]);
    if (!Array.isArray(rows) || rows.length !== 1) throw new Error("Não foi possível confirmar as notificações do usuário.");
    return parseRows(rows[0].records);
  }

  async markRead(userId: string, notificationId: number) {
    return this.updateOwned(userId, notificationId, `
      UPDATE session_agenda_notifications SET read_at = COALESCE(read_at, now())
      WHERE id = $2::integer AND recipient_user_id = $1::varchar
      RETURNING id
    `);
  }

  async remove(userId: string, notificationId: number) {
    return this.updateOwned(userId, notificationId, `
      DELETE FROM session_agenda_notifications
      WHERE id = $2::integer AND recipient_user_id = $1::varchar
      RETURNING id
    `);
  }

  async markAllRead(userId: string) {
    const rows = await this.sql(`
      WITH changed AS (
        UPDATE session_agenda_notifications SET read_at = now()
        WHERE recipient_user_id = $1::varchar AND read_at IS NULL
        RETURNING id
      )
      SELECT jsonb_build_object('updated', (SELECT count(*)::integer FROM changed)) AS result
    `, [userId]);
    return rows[0]?.result ?? { updated: 0 };
  }

  async clearForUser(userId: string) {
    const rows = await this.sql(`
      WITH changed AS (
        DELETE FROM session_agenda_notifications WHERE recipient_user_id = $1::varchar
        RETURNING id
      )
      SELECT jsonb_build_object('deleted', (SELECT count(*)::integer FROM changed)) AS result
    `, [userId]);
    return rows[0]?.result ?? { deleted: 0 };
  }

  start() {
    if (this.timer) return;
    const drain = () => { void this.dispatchDue().catch((error) => {
      console.error("Falha ao processar a fila de e-mails das pautas.");
    }); };
    this.timer = setInterval(drain, 30_000);
    this.timer.unref?.();
    drain();
  }

  async dispatchDue() {
    if (this.running) return;
    this.running = true;
    try {
      const isSimulated = this.simulate();
      const senderEmail = this.env.SESSION_AGENDA_NOTICE_FROM_EMAIL?.trim();
      if (!isSimulated && (!senderEmail || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(senderEmail))) {
        await this.sql(`
          UPDATE session_agenda_notifications
          SET email_status = 'blocked', email_started_at = NULL,
              email_last_error = 'Endereço institucional de envio não configurado.'
          WHERE email_status IN ('pending', 'failed')
        `);
        return;
      }
      if (!isSimulated) {
        await this.sql(`
          UPDATE session_agenda_notifications
          SET email_status = 'pending', email_last_error = NULL, email_next_attempt_at = now()
          WHERE email_status = 'blocked'
            AND email_last_error = 'Endereço institucional de envio não configurado.'
        `);
      }

      const rows = await this.sql(`
        WITH stale AS (
          UPDATE session_agenda_notifications
          SET email_status = CASE WHEN created_at <= now() - interval '23 hours' THEN 'uncertain' ELSE 'failed' END,
              email_started_at = NULL,
              email_last_error = CASE WHEN created_at <= now() - interval '23 hours'
                THEN 'Resultado do envio incerto; conferência manual necessária.'
                ELSE 'A tentativa anterior expirou sem confirmação.' END
          WHERE email_status = 'sending' AND email_started_at < now() - interval '5 minutes'
          RETURNING id
        ), expired AS (
          UPDATE session_agenda_notifications
          SET email_status = 'uncertain',
              email_last_error = 'Resultado do envio incerto; conferência manual necessária.'
          WHERE email_status IN ('pending', 'failed') AND created_at <= now() - interval '23 hours'
          RETURNING id
        ), due AS (
          SELECT id FROM session_agenda_notifications
          WHERE email_status IN ('pending', 'failed')
            AND email_next_attempt_at <= now()
            AND created_at > now() - interval '23 hours'
            AND email_attempts < ${maxAttempts}
          ORDER BY created_at, id
          FOR UPDATE SKIP LOCKED
          LIMIT 25
        ), claimed AS (
          UPDATE session_agenda_notifications n
          SET email_status = 'sending', email_attempts = n.email_attempts + 1, email_started_at = now()
          FROM due WHERE n.id = due.id
          RETURNING n.id, n.message, n.recipient_email, n.link_path, n.email_attempts
        )
        SELECT COALESCE(jsonb_agg(to_jsonb(claimed)), '[]'::jsonb) AS records FROM claimed
      `);
      const messages = parseRows(rows[0]?.records ?? []);
      for (const item of messages) {
        const id = Number(item.id);
        try {
          if (isSimulated) {
            await this.setStatus(id, "simulated", null);
            continue;
          }
          const appUrl = new URL(this.env.SESSION_AGENDA_PUBLIC_URL || defaultPublicAppUrl);
          if (appUrl.protocol !== "https:") throw new Error("A URL pública configurada precisa usar HTTPS.");
          const link = new URL(String(item.link_path), appUrl).toString();
          const subject = "Atualização da pauta — Sistema Legislativo";
          const message = String(item.message);
          const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172b35"><h2>Atualização da pauta</h2><p>${escapeHtml(message)}</p><p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 18px;background:#0b663c;color:#fff;text-decoration:none;border-radius:6px">Acessar a pauta da sessão</a></p><p>Entre com sua conta vinculada à legislatura para consultar a pauta e os documentos.</p></div>`;
          const sent = await this.send({
            to: String(item.recipient_email),
            from: `Câmara Municipal de Urânia <${senderEmail}>`,
            subject,
            text: `${message}\n\nLeia a pauta da sessão: ${link}\n\nEntre com sua conta de vereador vinculada à legislatura.`,
            html,
            idempotencyKey: `session-agenda-notice-${id}`,
          });
          if (sent) {
            await this.setStatus(id, "sent", null);
            continue;
          }
          throw new Error("O provedor de e-mail não confirmou o envio.");
        } catch (error) {
          const attempt = Number(item.email_attempts);
          const ageRows = await this.sql("SELECT (created_at <= now() - interval '23 hours') AS expired FROM session_agenda_notifications WHERE id=$1::integer", [id]);
          const expired = ageRows[0]?.expired === true;
          const status = expired ? "uncertain" : "failed";
          const delay = retryAfterMinutes[Math.min(Math.max(attempt - 1, 0), retryAfterMinutes.length - 1)];
          const message = expired
            ? "Resultado do envio incerto; conferência manual necessária."
            : attempt >= maxAttempts
              ? "Limite de tentativas atingido; conferência manual necessária."
              : error instanceof Error ? error.message : "Falha no envio.";
          await this.setFailure(id, status, message, delay);
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async updateOwned(userId: string, notificationId: number, statement: string) {
    const rows = await this.sql(`
      WITH changed AS (${statement})
      SELECT jsonb_build_object('updated', (SELECT count(*)::integer FROM changed)) AS result
    `, [userId, notificationId]);
    const result = rows[0]?.result;
    if (!result || Number(result.updated) !== 1) return false;
    return true;
  }

  private async setStatus(id: number, status: "sent" | "simulated", error: string | null) {
    await this.sql(`
      UPDATE session_agenda_notifications
      SET email_status = $2::varchar, email_sent_at = CASE WHEN $2::varchar='sent' THEN now() ELSE NULL END,
          email_started_at = NULL, email_last_error = $3::varchar
      WHERE id = $1::integer AND email_status = 'sending'
    `, [id, status, error]);
  }

  private async setFailure(id: number, status: string, error: string, delayMinutes: number) {
    const safeError = error.slice(0, 240);
    await this.sql(`
      UPDATE session_agenda_notifications
      SET email_status = $2::varchar, email_started_at = NULL,
          email_last_error = $3::varchar,
          email_next_attempt_at = now() + ($4::integer * interval '1 minute')
      WHERE id = $1::integer AND email_status = 'sending'
    `, [id, status, safeError, delayMinutes]);
  }
}
