-- Hương Hỏa v2 — Migration 08 (S4-05): Khóa chống gửi trùng nhắc lịch giỗ & tùy chọn email
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS event_id uuid REFERENCES public.memorial_events(id) ON DELETE CASCADE;

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS reminder_stage smallint;

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS dedup_key text;

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS email_sent boolean NOT NULL DEFAULT false;

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS email_provider text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'notifications_reminder_stage_chk'
  ) THEN
    ALTER TABLE public.notifications
      ADD CONSTRAINT notifications_reminder_stage_chk
      CHECK (reminder_stage IS NULL OR reminder_stage IN (1, 3, 7));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_dedup_key_uniq
  ON public.notifications(dedup_key)
  WHERE dedup_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_user_event_stage_uniq
  ON public.notifications(user_id, event_id, reminder_stage)
  WHERE event_id IS NOT NULL AND reminder_stage IS NOT NULL;

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS email_reminders_enabled boolean NOT NULL DEFAULT true;
