import { AuditLog } from '../models/index.js';

export async function audit(actor, action, targetType, targetId, details) {
  try {
    await AuditLog.create({ actorId: actor._id, action, targetType, targetId: String(targetId), details });
  } catch (err) {
    console.error(`[audit] could not record ${action}: ${err.message}`);
  }
}
