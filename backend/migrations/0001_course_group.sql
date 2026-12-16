-- Safe to apply to an existing PostgreSQL database; existing courses keep NULL.
ALTER TABLE courses ADD COLUMN IF NOT EXISTS group_name VARCHAR(120);
