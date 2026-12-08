-- Add soft-delete (30-day retention) and user deletion request (7-day processing) columns to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS deletedat TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS purgeafter TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deletedby UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deletereason TEXT,
  ADD COLUMN IF NOT EXISTS deletesource TEXT CHECK (deletesource IS NULL OR deletesource IN ('admin', 'user_request')),
  ADD COLUMN IF NOT EXISTS deletionrequestedat TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deletionscheduledfor TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deletionrequestreason TEXT,
  ADD COLUMN IF NOT EXISTS deletionrequeststatus TEXT CHECK (deletionrequeststatus IS NULL OR deletionrequeststatus IN ('pending'));

CREATE INDEX IF NOT EXISTS idx_profiles_deletedat
  ON public.profiles (deletedat)
  WHERE deletedat IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_purgeafter
  ON public.profiles (purgeafter)
  WHERE purgeafter IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_deletion_request
  ON public.profiles (deletionscheduledfor)
  WHERE deletionrequeststatus = 'pending';
