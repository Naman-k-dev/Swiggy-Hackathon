// ==============================================================================
// SWIGGY CAMPUS CIRCLES - CIRCLEGUARD SECURITY & AUDIT SYSTEM
// Provides secure backend helpers, authorization validation, and audit logging
// ==============================================================================

export interface SecurityAuditEvent {
  userId: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  severity: 'info' | 'warning' | 'critical';
  metadata?: Record<string, unknown>;
}

export function validateCartItemOwnership(
  tokenUserId: string,
  itemUserId: string
): boolean {
  if (!tokenUserId || !itemUserId) return false;
  return tokenUserId === itemUserId;
}

export function validateAdminPrivilege(
  adminId: string,
  requesterId: string
): boolean {
  if (!adminId || !requesterId) return false;
  return adminId === requesterId;
}

export function sanitizeInputString(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<\/?[a-z][^>]*>/gi, ' ')
    .replace(/\bon\w+\s*=\s*("[^"]*"|'[^']*'|[^\s"'`=<>]+)/gi, '')
    .replace(/(javascript|data|vbscript)\s*:/gi, '')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function generateSecurityAuditLog(event: SecurityAuditEvent): {
  logId: string;
  timestamp: string;
  status: string;
} {
  const logId = (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
    ? `AUDIT-${crypto.randomUUID()}`
    : `AUDIT-${Math.random().toString(36).substring(2, 12).toUpperCase()}-${Date.now().toString(36)}`;
  const timestamp = new Date().toISOString();

  // In production / database, this writes to security_audit_events table
  console.log(`[CircleGuard Audit] [${event.severity.toUpperCase()}] ${event.action} by ${event.userId} on ${event.resourceType}:${event.resourceId || 'N/A'}`, event.metadata || {});

  return {
    logId,
    timestamp,
    status: 'recorded',
  };
}
