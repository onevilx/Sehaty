-- Retired interface language: preserve accounts and clinic settings, using English.
UPDATE "users" SET "locale" = 'en' WHERE "locale" = 'fr';
UPDATE "clinics" SET "default_language" = 'en' WHERE "default_language" = 'fr';
