-- Beach Deletion Retention (30 days) & Owner 7-Day Deletion Request Workflow
-- Safe to run multiple times (idempotent).

ALTER TABLE public.beaches
  ADD COLUMN IF NOT EXISTS deletedat timestamptz NULL,
  ADD COLUMN IF NOT EXISTS purgeafter timestamptz NULL,
  ADD COLUMN IF NOT EXISTS deletedby uuid NULL,
  ADD COLUMN IF NOT EXISTS deletereason text NULL,
  ADD COLUMN IF NOT EXISTS deletesource text NULL,
  ADD COLUMN IF NOT EXISTS deletionrequeststatus text NULL,
  ADD COLUMN IF NOT EXISTS deletionrequestedat timestamptz NULL,
  ADD COLUMN IF NOT EXISTS deletionscheduledfor timestamptz NULL,
  ADD COLUMN IF NOT EXISTS deletionrequestreason text NULL;

CREATE INDEX IF NOT EXISTS idx_beaches_deletedat
  ON public.beaches (deletedat)
  WHERE deletedat IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_beaches_purgeafter
  ON public.beaches (purgeafter)
  WHERE purgeafter IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_beaches_deletion_request_pending
  ON public.beaches (deletionscheduledfor)
  WHERE deletionrequeststatus = 'pending';
