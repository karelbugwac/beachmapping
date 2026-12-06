ALTER TABLE public.beaches
  ADD COLUMN IF NOT EXISTS coverimageposition text NOT NULL DEFAULT '50% 50%';