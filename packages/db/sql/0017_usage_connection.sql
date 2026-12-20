ALTER TABLE usage_events DROP CONSTRAINT IF EXISTS usage_events_connection_id_fkey;
ALTER TABLE usage_events
  ADD CONSTRAINT usage_events_connection_id_fkey
  FOREIGN KEY (connection_id) REFERENCES connections (id) ON DELETE SET NULL;
