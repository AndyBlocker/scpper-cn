-- PostgreSQL must commit this value before it is used in CHECK constraints.
ALTER TYPE "ContentModerationType" ADD VALUE IF NOT EXISTS 'FORUM_POST';
