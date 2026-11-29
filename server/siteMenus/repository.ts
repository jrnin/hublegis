import { menuDocumentSchema, type MenuDocument } from "../../shared/siteMenus";
import { defaultMenuItems } from "../../shared/siteMenuDefaults";

export type MenuSql = (query: string, params?: unknown[]) => Promise<any[]>;
export class MenuConflictError extends Error {}
export class SiteMenuRepository {
  constructor(private sql: MenuSql) {}
  async initialize() {
    menuDocumentSchema.parse({ revision: 0, items: defaultMenuItems });
    await this.sql(`WITH seeded AS (
      INSERT INTO site_menu_configuration(id, revision, items) VALUES (1, 0, $1::jsonb)
      ON CONFLICT (id) DO NOTHING RETURNING id
    ) SELECT count(*)::integer AS inserted FROM seeded`, [JSON.stringify(defaultMenuItems)]);
  }
  async read(): Promise<MenuDocument> {
    const rows = await this.sql(`SELECT jsonb_build_object('revision',revision,'items',items) AS document
      FROM site_menu_configuration WHERE id=1`);
    if (rows.length !== 1) throw new Error("A configuração dos menus não foi encontrada.");
    return menuDocumentSchema.parse(rows[0].document);
  }
  async save(input: unknown): Promise<MenuDocument> {
    const document = menuDocumentSchema.parse(input);
    // Existing deployments store updated_by as an integer, while application user IDs are text.
    // Keep menu saves compatible until that column is migrated through the supported schema flow.
    const rows = await this.sql(`WITH changed AS (
      UPDATE site_menu_configuration SET items=$1::jsonb, revision=revision+1,
        updated_at=now()
      WHERE id=1 AND revision=$2::integer
      RETURNING revision, items
    ) SELECT COALESCE(jsonb_agg(jsonb_build_object('revision',revision,'items',items)), '[]'::jsonb) AS documents
      FROM changed`, [JSON.stringify(document.items), document.revision]);
    const documents = rows[0]?.documents;
    if (!Array.isArray(documents)) throw new Error("Não foi possível confirmar o salvamento dos menus.");
    if (!documents.length) throw new MenuConflictError("Os menus foram alterados por outro administrador. Recarregue antes de salvar.");
    return menuDocumentSchema.parse(documents[0]);
  }
}
