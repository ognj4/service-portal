-- CreateIndex
CREATE INDEX "AuditLog_action_entityId_createdAt_idx" ON "AuditLog"("action", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_ipAddress_createdAt_idx" ON "AuditLog"("action", "ipAddress", "createdAt");
