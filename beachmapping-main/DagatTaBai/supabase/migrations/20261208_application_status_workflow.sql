-- Migration: Add application status workflow stages
-- Date: 2026-12-08
-- Description: Add new status values for beach owner application workflow

-- First, check if the status column exists and what type it is
-- The status column should be text/varchar type
-- We'll update existing 'pending' records to map to the new workflow

-- Step 1: Update existing statuses to match new workflow
-- Map old 'pending' to 'under_review' (since pending means submitted but not yet reviewed)
UPDATE public."ownerapplications"
SET status = 'under_review'
WHERE status = 'pending';

-- Step 2: Ensure all status values are valid
-- The new workflow is:
-- pending: Application hasn't been reviewed yet (initial state)
-- under_review: Admin is reviewing the application
-- for_approval: Waiting for final decision
-- approved: Final approval
-- rejected: Final rejection

-- Step 3: Add a constraint to ensure only valid statuses are used
-- Note: This is optional but recommended for data integrity
-- Uncomment if you want to enforce status values at database level

-- ALTER TABLE public."ownerapplications"
-- ADD CONSTRAINT ownerapplications_status_check
-- CHECK (status IN ('pending', 'under_review', 'for_approval', 'approved', 'rejected'));

-- Step 4: Update statusupdatedat when status changes
-- This ensures we track when each status was reached
-- (If you have a trigger or want to add one, you can do it here)

-- Example trigger to auto-update statusupdatedat (optional)
-- CREATE OR REPLACE FUNCTION update_ownerapplication_status_timestamp()
-- RETURNS TRIGGER AS $$
-- BEGIN
--   IF OLD.status IS DISTINCT FROM NEW.status THEN
--     NEW.statusupdatedat = NOW();
--   END IF;
--   RETURN NEW;
-- END;
-- $$ LANGUAGE plpgsql;

-- DROP TRIGGER IF EXISTS trigger_update_ownerapplication_status ON public."ownerapplications";
-- CREATE TRIGGER trigger_update_ownerapplication_status
-- BEFORE UPDATE ON public."ownerapplications"
-- FOR EACH ROW
-- EXECUTE FUNCTION update_ownerapplication_status_timestamp();

-- Step 5: Add indexes for better query performance on status field
CREATE INDEX IF NOT EXISTS idx_ownerapplications_status ON public."ownerapplications"(status);
CREATE INDEX IF NOT EXISTS idx_ownerapplications_applicantuserid_status ON public."ownerapplications"(applicantuserid, status);

-- Step 6: Verify the migration
-- Run this query to check the distribution of statuses:
-- SELECT status, COUNT(*) FROM public."ownerapplications" GROUP BY status;

COMMENT ON COLUMN public."ownerapplications".status IS 'Application status: pending, under_review, for_approval, approved, rejected';
