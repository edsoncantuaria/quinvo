ALTER TABLE orders ADD COLUMN scheduled_proposed_at INTEGER;
ALTER TABLE orders ADD COLUMN scheduled_proposed_by TEXT;
ALTER TABLE users ADD COLUMN oficio TEXT;
ALTER TABLE users ADD COLUMN bio TEXT;
ALTER TABLE users ADD COLUMN foto TEXT;
