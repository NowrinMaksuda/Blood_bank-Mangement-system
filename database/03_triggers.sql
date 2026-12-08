-- =====================================================================
-- BloodBridge  |  Triggers
-- =====================================================================

-- ---------------------------------------------------------------------
-- T1. trg_donation_before : enforce the 90-day rule
--     A completed donation is rejected if the same donor has another
--     completed donation less than 90 days away.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_fn_donation_before() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status = 'completed'
       AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'completed') THEN
        IF EXISTS (SELECT 1 FROM donations d
                   WHERE d.donor_id = NEW.donor_id
                     AND d.status = 'completed'
                     AND d.donation_id <> COALESCE(NEW.donation_id, -1)
                     AND ABS(d.donation_date - NEW.donation_date) < 90) THEN
            RAISE EXCEPTION 'Donor % donated less than 90 days apart. Donation not allowed.', NEW.donor_id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_donation_before
BEFORE INSERT OR UPDATE OF status ON donations
FOR EACH ROW EXECUTE FUNCTION trg_fn_donation_before();

-- ---------------------------------------------------------------------
-- T2. trg_donation_after : a completed donation creates the blood unit
--     (1:1) and updates the donor's last_donation_date / is_eligible.
--     Red cells expire 42 days after collection.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_fn_donation_after() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
    v_group INT;
BEGIN
    IF NEW.status = 'completed'
       AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'completed') THEN
        SELECT blood_group_id INTO v_group FROM donors WHERE donor_id = NEW.donor_id;

        INSERT INTO blood_units (donation_id, blood_group_id, collected_date, expiry_date, status, storage_location)
        VALUES (NEW.donation_id, v_group, NEW.donation_date, NEW.donation_date + 42,
                CASE WHEN NEW.donation_date + 42 < CURRENT_DATE THEN 'expired'::unit_status
                     ELSE 'available'::unit_status END,
                'Fridge-' || (1 + NEW.donation_id % 3));

        UPDATE donors
        SET last_donation_date = GREATEST(COALESCE(last_donation_date, NEW.donation_date), NEW.donation_date),
            is_eligible = (GREATEST(COALESCE(last_donation_date, NEW.donation_date), NEW.donation_date)
                           <= CURRENT_DATE - 90)
        WHERE donor_id = NEW.donor_id;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_donation_after
AFTER INSERT OR UPDATE OF status ON donations
FOR EACH ROW EXECUTE FUNCTION trg_fn_donation_after();

-- ---------------------------------------------------------------------
-- T3. trg_stock_alert : low-stock alerts
--     Whenever a blood unit is added, changed or removed, count the
--     usable units for that group. Below min_stock_level -> open a
--     'low_stock' alert (or refresh the open one). Back at/above the
--     minimum -> resolve the open alerts automatically.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_fn_stock_alert() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
    v_group INT := COALESCE(NEW.blood_group_id, OLD.blood_group_id);
    v_min   INT;
    v_count INT;
BEGIN
    SELECT min_stock_level INTO v_min FROM blood_groups WHERE blood_group_id = v_group;
    SELECT COUNT(*) INTO v_count FROM blood_units
    WHERE blood_group_id = v_group AND status = 'available' AND expiry_date >= CURRENT_DATE;

    IF v_count < v_min THEN
        IF EXISTS (SELECT 1 FROM stock_alerts
                   WHERE blood_group_id = v_group AND alert_type = 'low_stock' AND NOT is_resolved) THEN
            UPDATE stock_alerts SET units_available = v_count
            WHERE blood_group_id = v_group AND alert_type = 'low_stock' AND NOT is_resolved;
        ELSE
            INSERT INTO stock_alerts (blood_group_id, units_available, alert_type)
            VALUES (v_group, v_count, 'low_stock');
        END IF;
    ELSE
        UPDATE stock_alerts SET is_resolved = TRUE
        WHERE blood_group_id = v_group AND alert_type = 'low_stock' AND NOT is_resolved;
    END IF;
    RETURN NULL;   -- AFTER trigger, return value ignored
END;
$$;

CREATE TRIGGER trg_stock_alert
AFTER INSERT OR UPDATE OF status, expiry_date, blood_group_id OR DELETE ON blood_units
FOR EACH ROW EXECUTE FUNCTION trg_fn_stock_alert();

-- ---------------------------------------------------------------------
-- T4. trg_allocation_sync : keeps blood_units and blood_requests in step
--     with request_allocations.
--       reserved  -> unit 'reserved'
--       issued    -> unit 'used'
--       released  -> unit 'available' (if not expired)
--     Then the request status is recalculated from its active allocations:
--       active units >= units_needed  -> 'fulfilled'
--       otherwise                     -> 'pending'  (still waiting for units;
--                                        v_request_overview.units_allocated
--                                        shows how many it already holds)
-- ---------------------------------------------------------------------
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

CREATE TRIGGER trg_allocation_sync
AFTER INSERT OR UPDATE OF status ON request_allocations
FOR EACH ROW EXECUTE FUNCTION trg_fn_allocation_sync();

-- ---------------------------------------------------------------------
-- T5. trg_request_units_sync : if units_needed is edited, re-check the
--     status against the units the request already holds, so a request
--     never shows 'pending' while it already has all the units it needs
--     (or 'fulfilled' while it needs more).
-- ---------------------------------------------------------------------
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
