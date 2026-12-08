-- =====================================================================
-- BloodBridge  |  CSE 2291  |  PostgreSQL schema
-- 10 tables, matches the ER diagram exactly.
--   1:1  users -> donors, donations -> blood_units
--   1:M  hospitals -> blood_requests, donors -> donations, ...
--   M:N  blood_requests <-> blood_units   (request_allocations)
--        blood_requests <-> donors        (donor_contact_log)
-- Run order: 01_schema -> 02_functions -> 03_triggers -> 04_sample_data
-- =====================================================================

DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;

-- ---------- ENUM types (the "ENUM" columns in the ER diagram) --------
CREATE TYPE user_role       AS ENUM ('admin', 'staff', 'donor');
CREATE TYPE user_status     AS ENUM ('active', 'inactive');
CREATE TYPE gender_type     AS ENUM ('male', 'female', 'other');
CREATE TYPE donation_status AS ENUM ('pending', 'completed', 'rejected');
CREATE TYPE unit_status     AS ENUM ('available', 'reserved', 'used', 'expired');
CREATE TYPE urgency_type    AS ENUM ('normal', 'urgent', 'critical');
CREATE TYPE request_status  AS ENUM ('pending', 'fulfilled', 'cancelled');
CREATE TYPE alloc_status    AS ENUM ('reserved', 'issued', 'released');
CREATE TYPE alert_type      AS ENUM ('low_stock', 'expiring_soon', 'expired');
CREATE TYPE response_type   AS ENUM ('pending', 'accepted', 'declined', 'no_response');

-- ---------- 1. hospitals ---------------------------------------------
CREATE TABLE hospitals (
    hospital_id  SERIAL PRIMARY KEY,
    name         VARCHAR(150) NOT NULL,
    city         VARCHAR(50)  NOT NULL,
    address      TEXT,
    phone        VARCHAR(20)
);

-- ---------- 2. users (every login) -----------------------------------
CREATE TABLE users (
    user_id        SERIAL PRIMARY KEY,
    email          VARCHAR(100) NOT NULL UNIQUE,
    password_hash  VARCHAR(255) NOT NULL,
    role           user_role    NOT NULL,
    hospital_id    INT REFERENCES hospitals(hospital_id) ON DELETE SET NULL,
    status         user_status  NOT NULL DEFAULT 'active',
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    firebase_uid   VARCHAR(128),                 -- links this row to its Firebase login
    -- staff must belong to a hospital, admin/donor must not
    CONSTRAINT chk_staff_hospital CHECK (
        (role = 'staff' AND hospital_id IS NOT NULL) OR
        (role <> 'staff' AND hospital_id IS NULL)
    ),
    CONSTRAINT chk_email_format CHECK (email LIKE '%_@_%._%')
);

-- ---------- 3. blood_groups ------------------------------------------
CREATE TABLE blood_groups (
    blood_group_id  SERIAL PRIMARY KEY,
    group_name      VARCHAR(3) NOT NULL UNIQUE,
    min_stock_level INT        NOT NULL DEFAULT 3 CHECK (min_stock_level >= 0),
    description     TEXT
);

-- ---------- 4. donors  (1:1 with users) ------------------------------
CREATE TABLE donors (
    donor_id            SERIAL PRIMARY KEY,
    user_id             INT NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
    blood_group_id      INT NOT NULL REFERENCES blood_groups(blood_group_id),
    full_name           VARCHAR(100) NOT NULL,
    gender              gender_type  NOT NULL,
    date_of_birth       DATE         NOT NULL,
    phone               VARCHAR(20),
    city                VARCHAR(50)  NOT NULL,
    last_donation_date  DATE,
    is_eligible         BOOLEAN      NOT NULL DEFAULT TRUE,
    CONSTRAINT chk_dob CHECK (date_of_birth > DATE '1900-01-01')
);

-- ---------- 5. donations (donor 1:M donations) -----------------------
CREATE TABLE donations (
    donation_id    SERIAL PRIMARY KEY,
    donor_id       INT NOT NULL REFERENCES donors(donor_id) ON DELETE CASCADE,
    donation_date  DATE NOT NULL DEFAULT CURRENT_DATE,
    volume_ml      INT  NOT NULL DEFAULT 450 CHECK (volume_ml BETWEEN 300 AND 500),
    hemoglobin     DECIMAL(4,1) NOT NULL CHECK (hemoglobin BETWEEN 5 AND 25),
    status         donation_status NOT NULL DEFAULT 'completed',
    -- a donation can only be accepted if hemoglobin is at least 12.5 g/dL
    CONSTRAINT chk_hb_for_completed CHECK (status <> 'completed' OR hemoglobin >= 12.5)
);

-- ---------- 6. blood_units (donation 1:1 blood_unit) -----------------
CREATE TABLE blood_units (
    unit_id           SERIAL PRIMARY KEY,
    donation_id       INT NOT NULL UNIQUE REFERENCES donations(donation_id) ON DELETE CASCADE,
    blood_group_id    INT NOT NULL REFERENCES blood_groups(blood_group_id),
    collected_date    DATE NOT NULL,
    expiry_date       DATE NOT NULL,
    status            unit_status NOT NULL DEFAULT 'available',
    storage_location  VARCHAR(50),
    CONSTRAINT chk_expiry CHECK (expiry_date > collected_date)
);

-- ---------- 7. blood_requests ----------------------------------------
CREATE TABLE blood_requests (
    request_id      SERIAL PRIMARY KEY,
    hospital_id     INT NOT NULL REFERENCES hospitals(hospital_id),
    requested_by    INT NOT NULL REFERENCES users(user_id),
    blood_group_id  INT NOT NULL REFERENCES blood_groups(blood_group_id),
    units_needed    INT NOT NULL CHECK (units_needed > 0),
    urgency         urgency_type   NOT NULL DEFAULT 'normal',
    status          request_status NOT NULL DEFAULT 'pending',
    request_date    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    required_by     TIMESTAMP NOT NULL,
    CONSTRAINT chk_required_by CHECK (required_by >= request_date)
);

-- ---------- 8. request_allocations  (junction M:N) -------------------
CREATE TABLE request_allocations (
    allocation_id  SERIAL PRIMARY KEY,
    request_id     INT NOT NULL REFERENCES blood_requests(request_id) ON DELETE CASCADE,
    unit_id        INT NOT NULL REFERENCES blood_units(unit_id)       ON DELETE CASCADE,
    allocated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status         alloc_status NOT NULL DEFAULT 'reserved',
    UNIQUE (request_id, unit_id, allocated_at)
);

-- ---------- 9. donor_contact_log  (junction M:N) ---------------------
CREATE TABLE donor_contact_log (
    contact_id    SERIAL PRIMARY KEY,
    request_id    INT NOT NULL REFERENCES blood_requests(request_id) ON DELETE CASCADE,
    donor_id      INT NOT NULL REFERENCES donors(donor_id)           ON DELETE CASCADE,
    contacted_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    response      response_type NOT NULL DEFAULT 'pending',
    UNIQUE (request_id, donor_id)
);

-- ---------- 10. stock_alerts -----------------------------------------
CREATE TABLE stock_alerts (
    alert_id         SERIAL PRIMARY KEY,
    blood_group_id   INT NOT NULL REFERENCES blood_groups(blood_group_id) ON DELETE CASCADE,
    units_available  INT NOT NULL,
    alert_type       alert_type NOT NULL,
    created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_resolved      BOOLEAN NOT NULL DEFAULT FALSE
);

-- ---------- Indexes (speed up the searches the app does) -------------
CREATE INDEX idx_donors_group_city       ON donors (blood_group_id, city);
CREATE INDEX idx_donations_donor_date    ON donations (donor_id, donation_date);
CREATE INDEX idx_units_group_status_exp  ON blood_units (blood_group_id, status, expiry_date);
CREATE INDEX idx_requests_status         ON blood_requests (status, urgency);
CREATE INDEX idx_requests_hospital       ON blood_requests (hospital_id);
CREATE INDEX idx_alloc_request           ON request_allocations (request_id);
CREATE INDEX idx_alloc_unit              ON request_allocations (unit_id);
-- A unit cannot be reserved/issued to two requests at the same time.
CREATE UNIQUE INDEX uq_one_active_allocation_per_unit
    ON request_allocations (unit_id)
    WHERE status IN ('reserved', 'issued');
CREATE INDEX idx_contact_donor           ON donor_contact_log (donor_id);
CREATE INDEX idx_alerts_open             ON stock_alerts (blood_group_id) WHERE is_resolved = FALSE;

-- ---------- Views ----------------------------------------------------
-- Current usable stock per blood group vs. its minimum level
CREATE VIEW v_stock_summary AS
SELECT bg.blood_group_id,
       bg.group_name,
       bg.min_stock_level,
       COUNT(bu.unit_id) FILTER (WHERE bu.status = 'available'
                                   AND bu.expiry_date >= CURRENT_DATE)   AS available_units,
       COUNT(bu.unit_id) FILTER (WHERE bu.status = 'reserved')           AS reserved_units,
       COUNT(bu.unit_id) FILTER (WHERE bu.status = 'available'
                                   AND bu.expiry_date BETWEEN CURRENT_DATE
                                       AND CURRENT_DATE + 7)             AS expiring_in_7_days
FROM blood_groups bg
LEFT JOIN blood_units bu ON bu.blood_group_id = bg.blood_group_id
GROUP BY bg.blood_group_id, bg.group_name, bg.min_stock_level;

-- Request list with hospital, group and how many units are already allocated (reserved or issued)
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
