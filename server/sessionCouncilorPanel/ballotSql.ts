export const presidencySql = `(actor.role = 'councilor' AND actor.legislature_id = e.legislature_id AND EXISTS (
  SELECT 1 FROM board_members bm JOIN boards b ON b.id = bm.board_id
  WHERE bm.user_id = actor.id AND bm.role = 'Presidente' AND b.legislature_id = e.legislature_id
    AND e.event_date::date BETWEEN b.start_date AND b.end_date
))`;

// Snapshot the entire version family, including immutable storage keys, inside the opening statement.
export function roundDocumentsSql(item: string) {
  return `(
    WITH RECURSIVE family AS (
      SELECT d.id, d.parent_document_id FROM documents d WHERE d.id = NULLIF(${item}->>'documentId','')::integer
      UNION
      SELECT d.id, d.parent_document_id FROM documents d JOIN family f ON d.id = f.parent_document_id OR d.parent_document_id = f.id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', d.id, 'documentNumber', d.document_number, 'documentType', d.document_type,
      'documentDate', d.document_date::text, 'description', d.description,
      'parentDocumentId', d.parent_document_id, 'activityId', d.activity_id,
      'filePath', d.file_path, 'fileName', d.file_name, 'fileType', d.file_type
    ) ORDER BY d.id), '[]'::jsonb)
    FROM documents d WHERE d.id IN (SELECT id FROM family)
      OR d.activity_id = NULLIF(${item}->>'activityId','')::integer
  )`;
}
