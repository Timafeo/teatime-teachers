ALTER TABLE users DROP CONSTRAINT IF EXISTS users_key_choice_check;
UPDATE users SET key_choice = 'openai:personal' WHERE key_choice = 'personal';
UPDATE users SET key_choice = 'openai:school' WHERE key_choice = 'organizational';
