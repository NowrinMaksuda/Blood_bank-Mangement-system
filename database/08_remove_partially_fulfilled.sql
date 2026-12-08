-- =====================================================================
-- Migration: remove the 'partially_fulfilled' request status.
-- Only needed for a database created BEFORE this change (a fresh run of
-- 00_run_all.sql already has the new enum and triggers).
--   psql -U postgres -d bloodbridge -f 08_remove_partially_fulfilled.sql
-- Rule after this script:
--   fulfilled = units held (reserved/issued) >= units_needed
--   pending   = still waiting for units (units held are shown separately
--               as "units_allocated"), cancelled = cancelled by staff/admin.
-- =====================================================================
BEGIN;

DROP VIEW IF EXISTS v_request_overview;

-- former partially fulfilled requests are simply still pending (their allocations are untouched)
ALTER TABLE blood_requests ALTER COLUMN status TYPE TEXT;
UPDATE blood_requests SET status = 'pending' WHERE status = 'partially_fulfilled';
ALTER TABLE blood_requests ALTER COLUMN status DROP DEFAULT;

DROP TYPE request_status;
CREATE TYPE request_status AS ENUM ('pending', 'fulfilled', 'cancelled');

ALTER TABLE blood_requests ALTER COLUMN status TYPE request_status USING status::request_status;
ALTER TABLE blood_requests ALTER COLUMN status SET DEFAULT 'pending';

CREATE VIEW v_request_overview AS
SELECT r.request_id, r.hospital_id, h.name AS hospital, h.city,
       bg.group_name, r.units_needed, r.urgency, r.status,
       r.request_date, r.required_by,
       COALESCE(SUM(1) FILTER (WHERE ra.status <> 'released'), 0) AS units_allocated
FROM blood_requests r
JOIN hospitals h      ON h.hospital_id = r.hospital_id
JOIN blood_groups bg  ON bg.blood_group_id = r.blood_group_id
LEFT JOIN request_allocations ra ON ra.request_id = r.request_id
GROUP BY r.request_id, h.name, h.city, bg.group_name;

-- updated status rule (same as T4 in 03_triggers.sql; the trigger itself already exists)
CREATE OR REPLACE FUNCTION trg_fn_allocation_sync() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
    v_active INT;
    v_needed INT;
    v_status request_status;
BEGIN
    UPDATE blood_units
    SET status = CASE NEW.status
                   WHEN 'reserved' THEN 'reserved'::unit_status
                   WHEN 'issued'   THEN 'used'::unit_status
                   ELSE CASE WHEN expiry_date < CURRENT_DATE THEN 'expired'::unit_status
                             ELSE 'available'::unit_status END
                 END
    WHERE unit_id = NEW.unit_id;

    SELECT units_needed, status INTO v_needed, v_status FROM blood_requests WHERE request_id = NEW.request_id;
    IF v_status <> 'cancelled' THEN
        SELECT COUNT(*) INTO v_active FROM request_allocations
        WHERE request_id = NEW.request_id AND status <> 'released';

        UPDATE blood_requests
        SET status = CASE WHEN v_active >= v_needed THEN 'fulfilled'::request_status
                          ELSE 'pending'::request_status END
        WHERE request_id = NEW.request_id;
    END IF;
    RETURN NULL;
END;
$$;


-- new trigger T5 (same as in 03_triggers.sql)
CREATE OR REPLACE FUNCTION trg_fn_request_units_sync() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
    v_active INT;
BEGIN
    IF NEW.status <> 'cancelled' THEN
        SELECT COUNT(*) INTO v_active FROM request_allocations
        WHERE request_id = NEW.request_id AND status <> 'released';
        NEW.status := CASE WHEN v_active >= NEW.units_needed THEN 'fulfilled'::request_status
                           ELSE 'pending'::request_status END;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_request_units_sync
BEFORE UPDATE OF units_needed ON blood_requests
FOR EACH ROW EXECUTE FUNCTION trg_fn_request_units_sync();

COMMIT;
