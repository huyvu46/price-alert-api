-- CreateIndex
CREATE INDEX "alerts_active_symbol_direction_threshold_idx" ON "alerts"("symbol", "direction", "threshold") WHERE ("active" = true);
