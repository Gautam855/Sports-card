-- Existing articles start in Blog. Re-running a deploy preserves editorial choices.
ALTER TABLE news ADD COLUMN IF NOT EXISTS is_news boolean NOT NULL DEFAULT false;
