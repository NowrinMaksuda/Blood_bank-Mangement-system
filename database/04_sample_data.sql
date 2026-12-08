-- =====================================================================
-- BloodBridge  |  Sample data
-- Dates are relative to CURRENT_DATE so the data stays "fresh" whenever
-- you run it. All demo accounts use the password:  Pass@123
-- =====================================================================

-- ---------- blood groups (8) -----------------------------------------
INSERT INTO blood_groups (group_name, min_stock_level, description) VALUES
 ('A+',  2, 'Can receive A+, A-, O+, O-'),
 ('A-',  1, 'Can receive A-, O-'),
 ('B+',  2, 'Can receive B+, B-, O+, O-'),
 ('B-',  1, 'Can receive B-, O-'),
 ('AB+', 1, 'Universal recipient'),
 ('AB-', 1, 'Can receive AB-, A-, B-, O-'),
 ('O+',  3, 'Most common group'),
 ('O-',  2, 'Universal donor');

-- ---------- hospitals (4) --------------------------------------------
INSERT INTO hospitals (name, city, address, phone) VALUES
 ('Dhaka Medical College Hospital',          'Dhaka',      'Secretariat Rd, Dhaka 1000',    '02-55165088'),
 ('Square Hospital',                         'Dhaka',      '18/F Bir Uttam Qazi Nuruzzaman Sarak, Panthapath', '10616'),
 ('Chattogram Medical College Hospital',     'Chattogram', 'K.B. Fazlul Kader Rd, Panchlaish',  '031-630000'),
 ('Sylhet MAG Osmani Medical College Hospital', 'Sylhet',  'Medical Rd, Sylhet 3100',       '0821-713667');

-- ---------- users: 1 admin, 4 staff, 16 donors ------------------------
INSERT INTO users (email, password_hash, role, hospital_id, status) VALUES
 ('admin@bloodbridge.org',  'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'admin', NULL, 'active'),
 ('staff.dmch@bloodbridge.org',   'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'staff', 1, 'active'),
 ('staff.square@bloodbridge.org', 'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'staff', 2, 'active'),
 ('staff.cmch@bloodbridge.org',   'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'staff', 3, 'active'),
 ('staff.osmani@bloodbridge.org', 'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'staff', 4, 'active'),
 ('rahim@example.com',   'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('karim@example.com',   'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('nusrat@example.com',  'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('sadia@example.com',   'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('tanvir@example.com',  'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('mehedi@example.com',  'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('farhana@example.com', 'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('imran@example.com',   'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('shirin@example.com',  'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('rafiq@example.com',   'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('joya@example.com',    'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('habib@example.com',   'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('mitu@example.com',    'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('arif@example.com',    'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active'),
 ('sabbir@example.com',  'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'inactive'),
 ('tania@example.com',   'scrypt:32768:8:1$UIbgDYHjPMG4l92X$b7c3e24efc28e8f20cfecb9588eb7626c936136f1419512a6b4e406b5d9f78326d7a0d27bf79f296dd23589f8097a32d6fba64bac9220374811c506be205db5a', 'donor', NULL, 'active');

-- ---------- donors (user_id 6..21) -----------------------------------
-- blood_group_id: 1 A+, 2 A-, 3 B+, 4 B-, 5 AB+, 6 AB-, 7 O+, 8 O-
INSERT INTO donors (user_id, blood_group_id, full_name, gender, date_of_birth, phone, city) VALUES
 (6,  7, 'Rahim Uddin',      'male',   '1996-03-12', '01711000001', 'Dhaka'),
 (7,  1, 'Karim Hossain',    'male',   '1994-07-25', '01711000002', 'Dhaka'),
 (8,  3, 'Nusrat Jahan',     'female', '1998-11-02', '01711000003', 'Dhaka'),
 (9,  7, 'Sadia Islam',      'female', '1999-01-19', '01811000004', 'Chattogram'),
 (10, 2, 'Tanvir Ahmed',     'male',   '1993-05-30', '01711000005', 'Dhaka'),
 (11, 3, 'Mehedi Hasan',     'male',   '1997-09-14', '01911000006', 'Dhaka'),
 (12, 5, 'Farhana Akter',    'female', '2000-04-08', '01711000007', 'Dhaka'),
 (13, 8, 'Imran Khan',       'male',   '1992-12-21', '01711000008', 'Dhaka'),
 (14, 1, 'Shirin Sultana',   'female', '1995-06-17', '01711000009', 'Sylhet'),
 (15, 7, 'Rafiq Islam',      'male',   '1990-10-05', '01711000010', 'Dhaka'),
 (16, 4, 'Joya Rahman',      'female', '2001-02-27', '01611000011', 'Dhaka'),
 (17, 1, 'Habib Chowdhury',  'male',   '1991-08-09', '01811000012', 'Chattogram'),
 (18, 7, 'Mitu Das',         'female', '1996-12-30', '01711000013', 'Dhaka'),
 (19, 6, 'Arif Mahmud',      'male',   '1989-03-03', '01711000014', 'Rajshahi'),
 (20, 3, 'Sabbir Hossain',   'male',   '2002-07-11', '01711000015', 'Dhaka'),
 (21, 8, 'Tania Rahman',     'female', '1998-05-22', '01711000016', 'Dhaka');

-- ---------- donations -------------------------------------------------
-- Triggers will: check the 90-day rule, create the blood unit, update the
-- donor's last_donation_date/is_eligible and open/close stock alerts.
-- Inserted oldest first for each donor.
INSERT INTO donations (donor_id, donation_date, volume_ml, hemoglobin, status) VALUES
 (1,  CURRENT_DATE - 200, 450, 14.2, 'completed'),
 (2,  CURRENT_DATE - 150, 450, 13.8, 'completed'),
 (3,  CURRENT_DATE - 130, 350, 12.9, 'completed'),
 (12, CURRENT_DATE - 100, 450, 14.5, 'completed'),
 (14, CURRENT_DATE - 95,  450, 13.1, 'completed'),
 (13, CURRENT_DATE - 100, 450, 13.6, 'completed'),
 (3,  CURRENT_DATE - 35,  450, 13.0, 'completed'),
 (9,  CURRENT_DATE - 30,  450, 13.9, 'completed'),
 (6,  CURRENT_DATE - 25,  450, 14.0, 'completed'),
 (1,  CURRENT_DATE - 20,  450, 14.4, 'completed'),
 (15, CURRENT_DATE - 20,  450, 11.2, 'rejected'),     -- low hemoglobin, no unit created
 (11, CURRENT_DATE - 18,  450, 12.8, 'completed'),
 (4,  CURRENT_DATE - 37,  450, 13.3, 'completed'),
 (8,  CURRENT_DATE - 12,  450, 15.0, 'completed'),
 (2,  CURRENT_DATE - 10,  450, 13.7, 'completed'),
 (5,  CURRENT_DATE - 8,   450, 13.2, 'completed'),
 (7,  CURRENT_DATE - 5,   450, 12.7, 'completed'),
 (10, CURRENT_DATE - 2,   450, 14.1, 'completed');

-- ---------- blood requests -------------------------------------------
INSERT INTO blood_requests (hospital_id, requested_by, blood_group_id, units_needed, urgency, status, request_date, required_by) VALUES
 (1, 2, 1, 2, 'normal',   'pending',   CURRENT_TIMESTAMP - INTERVAL '3 days',  CURRENT_TIMESTAMP + INTERVAL '2 days'),   -- R1 A+  x2
 (2, 3, 8, 3, 'critical', 'pending',   CURRENT_TIMESTAMP - INTERVAL '1 day',   CURRENT_TIMESTAMP + INTERVAL '1 day'),    -- R2 O-  x3
 (3, 4, 7, 2, 'urgent',   'pending',   CURRENT_TIMESTAMP - INTERVAL '6 hours', CURRENT_TIMESTAMP + INTERVAL '2 days'),   -- R3 O+  x2
 (4, 5, 3, 1, 'normal',   'cancelled', CURRENT_TIMESTAMP - INTERVAL '5 days',  CURRENT_TIMESTAMP + INTERVAL '1 day'),    -- R4 B+  x1 (cancelled)
 (1, 2, 6, 1, 'critical', 'pending',   CURRENT_TIMESTAMP - INTERVAL '2 hours', CURRENT_TIMESTAMP + INTERVAL '1 day'),    -- R5 AB- x1
 (2, 3, 3, 1, 'normal',   'pending',   CURRENT_TIMESTAMP - INTERVAL '4 days',  CURRENT_TIMESTAMP + INTERVAL '1 day');    -- R6 B+  x1

-- Allocate stock (oldest expiry first) using the stored procedure
CALL sp_allocate_units(1);   -- R1: fulfilled with 2 A+ units
CALL sp_allocate_units(2);   -- R2: only 1 O- unit exists, so it holds 1 of 3 units and stays pending
CALL sp_allocate_units(6);   -- R6: fulfilled with 1 B+ unit

-- Hand over some of the reserved units (issued -> unit becomes 'used')
UPDATE request_allocations SET status = 'issued' WHERE request_id IN (1, 6);

-- ---------- emergency donor contacts ---------------------------------
INSERT INTO donor_contact_log (request_id, donor_id, response) VALUES
 (2, 16, 'accepted'),     -- Tania (O-) agreed to donate for the critical O- request
 (3, 13, 'declined');     -- Mitu (O+) was contacted for the O+ request but declined

-- Housekeeping: expire old units, refresh eligibility, expiring-soon alerts
CALL sp_refresh_stock();
