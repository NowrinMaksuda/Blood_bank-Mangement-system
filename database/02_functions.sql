
-- =====================================================================
-- BloodBridge | Functions and Stored Procedures (PL/pgSQL)
-- =====================================================================


-- ---------------------------------------------------------------------
-- F1. fn_is_donor_eligible(donor_id)
--     A donor can donate again after 90 days from the last donation.
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_is_donor_eligible(p_donor_id INT)
RETURNS BOOLEAN
LANGUAGE plpgsql STABLE AS $$
DECLARE
    v_last DATE;
BEGIN
    SELECT last_donation_date
    INTO v_last
    FROM donors
    WHERE donor_id = p_donor_id;

    RETURN v_last IS NULL
        OR v_last <= CURRENT_DATE - 90;
END;
$$;


-- ---------------------------------------------------------------------
-- F2. fn_find_emergency_donors(request_id, same_city)
--     Finds eligible donors:
--     1. Same blood group
--     2. Active account
--     3. Eligible under 90-day rule
--     4. Not already contacted
--     5. Same city by default
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION fn_find_emergency_donors(
    p_request_id INT,
    p_same_city BOOLEAN DEFAULT TRUE
)
RETURNS TABLE (
    donor_id INT,
    full_name VARCHAR,
    phone VARCHAR,
    city VARCHAR,
    group_name VARCHAR,
    last_donation_date DATE,
    days_since_donation INT
)
LANGUAGE plpgsql STABLE AS $$
BEGIN
    RETURN QUERY
    SELECT
        d.donor_id,
        d.full_name,
        d.phone,
        d.city,
        bg.group_name,
        d.last_donation_date,
        CASE
            WHEN d.last_donation_date IS NULL THEN NULL
            ELSE (CURRENT_DATE - d.last_donation_date)::INT
        END

    FROM blood_requests r

    JOIN hospitals h
        ON h.hospital_id = r.hospital_id

    JOIN donors d
        ON d.blood_group_id = r.blood_group_id

    JOIN blood_groups bg
        ON bg.blood_group_id = d.blood_group_id

    JOIN users u
        ON u.user_id = d.user_id
       AND u.status = 'active'

    WHERE r.request_id = p_request_id

      AND fn_is_donor_eligible(d.donor_id)

      AND (
          NOT p_same_city
          OR LOWER(d.city) = LOWER(h.city)
      )

      AND NOT EXISTS (
          SELECT 1
          FROM donor_contact_log c
          WHERE c.request_id = r.request_id
            AND c.donor_id = d.donor_id
      )

    ORDER BY
        d.last_donation_date NULLS FIRST,
        d.full_name;

END;
$$;


-- ---------------------------------------------------------------------
-- P1. sp_allocate_units(request_id, INOUT allocated)
--
--     Blood Allocation Rules:
--     1. Same blood group as the request.
--     2. Blood must be available.
--     3. Blood must not be expired.
--     4. Blood expiry must be AFTER hospital required date.
--     5. FEFO: First Expiry First Out.
--     6. Previously reserved invalid units are released.
-- ---------------------------------------------------------------------

CREATE OR REPLACE PROCEDURE sp_allocate_units(
    p_request_id INT,
    INOUT p_allocated INT DEFAULT 0
)
LANGUAGE plpgsql AS $$
DECLARE
    v_req      blood_requests%ROWTYPE;
    v_have     INT;
    v_missing  INT;
    v_unit     INT;

BEGIN

    -- Get request information
    SELECT *
    INTO v_req
    FROM blood_requests
    WHERE request_id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Request % does not exist',
            p_request_id;
    END IF;


    -- Check request status
    IF v_req.status IN ('cancelled', 'fulfilled') THEN
        RAISE EXCEPTION
            'Request % is already %',
            p_request_id,
            v_req.status;
    END IF;


    -- Release previously reserved units that expire
    -- on or before the hospital required date.
    UPDATE request_allocations ra

    SET status = 'released'

    FROM blood_units bu

    WHERE ra.unit_id = bu.unit_id

      AND ra.request_id = p_request_id

      AND ra.status = 'reserved'

      AND bu.expiry_date <= v_req.required_by::DATE;


    -- Count existing valid allocations
    SELECT COUNT(*)
    INTO v_have

    FROM request_allocations ra

    JOIN blood_units bu
        ON bu.unit_id = ra.unit_id

    WHERE ra.request_id = p_request_id

      AND ra.status <> 'released'

      AND bu.expiry_date > v_req.required_by::DATE;


    -- Calculate missing units
    v_missing := v_req.units_needed - v_have;

    p_allocated := 0;


    -- Allocate only valid blood units
    -- FEFO: First Expiry First Out

    FOR v_unit IN

        SELECT unit_id

        FROM blood_units

        WHERE blood_group_id = v_req.blood_group_id

          AND status = 'available'

          AND expiry_date >= CURRENT_DATE

          AND expiry_date > v_req.required_by::DATE

        ORDER BY
            expiry_date ASC,
            unit_id ASC

        LIMIT GREATEST(v_missing, 0)

        FOR UPDATE SKIP LOCKED

    LOOP

        INSERT INTO request_allocations (
            request_id,
            unit_id
        )
        VALUES (
            p_request_id,
            v_unit
        );

        p_allocated := p_allocated + 1;

    END LOOP;

END;
$$;


-- ---------------------------------------------------------------------
-- P2. sp_cancel_request(request_id)
--     Cancels a request and releases reserved blood units.
-- ---------------------------------------------------------------------

CREATE OR REPLACE PROCEDURE sp_cancel_request(
    p_request_id INT
)
LANGUAGE plpgsql AS $$
BEGIN

    IF NOT EXISTS (
        SELECT 1
        FROM blood_requests
        WHERE request_id = p_request_id
    ) THEN

        RAISE EXCEPTION
            'Request % does not exist',
            p_request_id;

    END IF;


    IF EXISTS (
        SELECT 1
        FROM request_allocations
        WHERE request_id = p_request_id
          AND status = 'issued'
    ) THEN

        RAISE EXCEPTION
            'Request % already has issued units and cannot be cancelled',
            p_request_id;

    END IF;


    -- Release all reserved units
    UPDATE request_allocations

    SET status = 'released'

    WHERE request_id = p_request_id
      AND status = 'reserved';


    -- Update request status
    UPDATE blood_requests

    SET status = 'cancelled'

    WHERE request_id = p_request_id;

END;
$$;


-- ---------------------------------------------------------------------
-- P3. sp_refresh_stock()
--     Daily stock maintenance:
--     1. Marks expired available blood as expired.
--     2. Refreshes donor eligibility.
--     3. Creates expiring-soon alerts.
-- ---------------------------------------------------------------------

CREATE OR REPLACE PROCEDURE sp_refresh_stock()
LANGUAGE plpgsql AS $$
DECLARE
    g RECORD;

BEGIN

    -- Mark expired available blood units
    UPDATE blood_units

    SET status = 'expired'

    WHERE status = 'available'
      AND expiry_date < CURRENT_DATE;


    -- Refresh donor eligibility
    UPDATE donors

    SET is_eligible = fn_is_donor_eligible(donor_id);


    -- Generate stock alerts
    FOR g IN

        SELECT
            blood_group_id,

            COUNT(*) FILTER (
                WHERE status = 'available'
                  AND expiry_date BETWEEN CURRENT_DATE
                                      AND CURRENT_DATE + 7
            ) AS soon,

            COUNT(*) FILTER (
                WHERE status = 'available'
                  AND expiry_date >= CURRENT_DATE
            ) AS ok

        FROM blood_units

        GROUP BY blood_group_id

    LOOP

        IF g.soon > 0

           AND NOT EXISTS (
               SELECT 1
               FROM stock_alerts

               WHERE blood_group_id = g.blood_group_id
                 AND alert_type = 'expiring_soon'
                 AND NOT is_resolved
           )

        THEN

            INSERT INTO stock_alerts (
                blood_group_id,
                units_available,
                alert_type
            )
            VALUES (
                g.blood_group_id,
                g.soon,
                'expiring_soon'
            );


        ELSIF g.soon = 0 THEN

            UPDATE stock_alerts

            SET is_resolved = TRUE

            WHERE blood_group_id = g.blood_group_id
              AND alert_type = 'expiring_soon'
              AND NOT is_resolved;

        END IF;

    END LOOP;

END;
$$;


-- ---------------------------------------------------------------------
-- P4. sp_register_donor(...)
--     Creates user account and donor profile in one transaction.
-- ---------------------------------------------------------------------

CREATE OR REPLACE PROCEDURE sp_register_donor(
    p_email VARCHAR,
    p_password_hash VARCHAR,
    p_group_name VARCHAR,
    p_full_name VARCHAR,
    p_gender gender_type,
    p_dob DATE,
    p_phone VARCHAR,
    p_city VARCHAR
)
LANGUAGE plpgsql AS $$
DECLARE
    v_user_id INT;
    v_group   INT;

BEGIN

    -- Find blood group
    SELECT blood_group_id
    INTO v_group

    FROM blood_groups

    WHERE group_name = p_group_name;


    IF v_group IS NULL THEN

        RAISE EXCEPTION
            'Unknown blood group %',
            p_group_name;

    END IF;


    -- Check minimum donor age
    IF p_dob > CURRENT_DATE - INTERVAL '18 years' THEN

        RAISE EXCEPTION
            'Donor must be at least 18 years old';

    END IF;


    -- Create user account
    INSERT INTO users (
        email,
        password_hash,
        role
    )
    VALUES (
        p_email,
        p_password_hash,
        'donor'
    )

    RETURNING user_id INTO v_user_id;


    -- Create donor profile
    INSERT INTO donors (
        user_id,
        blood_group_id,
        full_name,
        gender,
        date_of_birth,
        phone,
        city
    )
    VALUES (
        v_user_id,
        v_group,
        p_full_name,
        p_gender,
        p_dob,
        p_phone,
        p_city
    );

END;
$$;


-- =====================================================================
-- END OF BLOODBRIDGE FUNCTIONS AND STORED PROCEDURES
-- =====================================================================
