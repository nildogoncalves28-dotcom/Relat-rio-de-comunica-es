/**
 * Reversão de lotes. O plano é uma função pura (testável); a execução está em
 * controllers/admin.ts dentro de uma transacção.
 */
export interface BatchLite { id: string; status: string; importedRows: number }
export interface RecordLite { id: string; importBatchId: string | null; editedAt: Date | null }

export interface RollbackPlan {
  safe: boolean;
  affectedIds: string[];
  blockers: string[];
}

export const REVERTIBLE = ['COMPLETED', 'COMPLETED_WITH_WARNINGS'];

export function planRollback(batch: BatchLite, records: RecordLite[]): RollbackPlan {
  const blockers: string[] = [];
  if (!REVERTIBLE.includes(batch.status)) blockers.push(`Estado ${batch.status} não permite reversão`);
  // apenas os registos criados por ESTE lote
  const own = records.filter((r) => r.importBatchId === batch.id);
  if (own.length !== batch.importedRows) blockers.push(`O lote criou ${batch.importedRows} registos, mas existem ${own.length}: encaminhar para revisão`);
  const edited = own.filter((r) => r.editedAt !== null);
  if (edited.length) blockers.push(`${edited.length} registo(s) foram alterados depois da importação`);
  return { safe: blockers.length === 0, affectedIds: own.map((r) => r.id), blockers };
}
