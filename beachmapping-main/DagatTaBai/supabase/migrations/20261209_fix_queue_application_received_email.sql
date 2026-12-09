-- Fix stale queue_application_received_email() body.
-- The live function still referenced the pre-rename table public.email_notifications
-- and pre-rename columns (applicant_email / applicant_full_name), which made every
-- INSERT into public.ownerapplications fail and blocked application submissions.

CREATE OR REPLACE FUNCTION public.queue_application_received_email()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN

    INSERT INTO public.emailnotifications (
        recipientemail,
        recipientname,
        notificationtype,
        applicationid,
        subject,
        message
    )
    VALUES (
        NEW.applicantemail,
        NEW.applicantfullname,
        'application_received',
        NEW.id,
        'Dagat Ta Bai - Application Received',
        'Your beach owner application has been received and is now under review.'
    );

    RETURN NEW;

END;
$$;
