-- Commit the enum addition before referencing it in table constraints.
ALTER TYPE "ContentModerationType" ADD VALUE IF NOT EXISTS 'FORUM_THREAD';
