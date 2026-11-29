import type { PublicSql } from "../ouvidoriaEsic/publicRepository";

// Original form options are bootstrap data, not a replacement for administrator settings.
export const originalActivityDocumentOptions = {
  activity: {
    type: [
      "Pauta", "Indicação", "Requerimento", "Resolução", "Mensagem", "Moção",
      "Projeto de Lei", "Projeto de Lei Ordinária", "Projeto de Lei Complementar",
      "Projeto de Decreto Legislativo", "Projeto de Decreto", "Projeto de Resolução",
      "Projeto de Emenda", "Ata",
    ],
    status: [
      "Arquivado", "Aguardando Análise", "Análise de Parecer", "Aguardando Deliberação",
      "Aguardando Despacho do Presidente", "Aguardando Envio ao Executivo", "Devolvida ao Autor",
      "Pronta para Pauta", "Tramitando em Conjunto", "Tramitação Finalizada", "Vetado",
    ],
    exercise: ["2026", "2025", "2024", "2023", "2022"],
  },
  document: {
    type: [
      "Pauta", "Portaria", "Decreto", "Decreto Legislativo", "Projeto de Decreto Legislativo",
      "Lei Complementar", "Emenda à Lei Orgânica", "Oficio", "Parecer", "Ata",
      "Lista de Presença", "Controle Interno", "Estatuto", "Lei Orgânica",
      "Estrutura Organizacional", "Audiência Pública", "Ato da Mesa", "Pareceres", "Regimento Interno",
    ],
    status: ["Vigente", "Revogada", "Alterada", "Suspenso"],
    exercise: ["2026", "2025", "2024", "2023", "2022"],
  },
};

export const originalActivityDocumentSettings = Object.entries(originalActivityDocumentOptions).flatMap(([module, categories]) =>
  Object.entries(categories).flatMap(([settingType, values]) =>
    values.map((value, index) => ({ module, settingType, value, sortOrder: index + 1 }))));

/**
 * Claim initialization and insert missing originals atomically. The marker prevents
 * subsequent restarts/publications from undoing deliberate administrator deletions.
 * Existing values, IDs and ordering are never modified.
 */
export async function initializeActivityDocumentSettings(database: PublicSql): Promise<number> {
  const [result] = await database.query<{ inserted: number }>(`
    WITH claimed AS (
      INSERT INTO activity_document_settings_initializations(key)
      VALUES ('original-form-options')
      ON CONFLICT (key) DO NOTHING RETURNING key
    ), originals AS (
      SELECT * FROM jsonb_to_recordset($1::jsonb)
        AS original(module text, "settingType" text, value text, "sortOrder" integer)
    ), inserted AS (
      INSERT INTO activity_document_settings(module, setting_type, value, sort_order)
      SELECT o.module, o."settingType", o.value, o."sortOrder" FROM originals o
      WHERE EXISTS (SELECT 1 FROM claimed)
        AND NOT EXISTS (SELECT 1 FROM activity_document_settings s
          WHERE s.module=o.module AND s.setting_type=o."settingType" AND s.value=o.value)
      RETURNING id
    )
    SELECT jsonb_build_array(jsonb_build_object('inserted',count(*)::integer)) AS records FROM inserted`,
  [JSON.stringify(originalActivityDocumentSettings)]);
  if (!result || !Number.isInteger(result.inserted)) throw new Error("Não foi possível confirmar as opções iniciais.");
  return result.inserted;
}
