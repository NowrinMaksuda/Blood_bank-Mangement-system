-- =====================================================================
-- BloodBridge  |  SQL queries for CA-2 practice and the viva
-- Every query below runs on the sample data. Read the comment above
-- each one, then try to write it yourself without looking.
-- =====================================================================

-- ======================= 1. BASIC: SELECT / INSERT / UPDATE / DELETE ==
-- 1.1 All hospitals, sorted by city then name
SELECT * FROM hospitals ORDER BY city, name;

-- 1.2 Only some columns, with aliases
SELECT donor_id AS id, full_name AS donor, city FROM donors ORDER BY full_name;

-- 1.3 INSERT a new donor-side row (a new hospital)
INSERT INTO hospitals (name, city, address, phone)
VALUES ('Rajshahi Medical College Hospital', 'Rajshahi', 'Rajshahi Sadar', '0721-772150');

-- 1.4 UPDATE : change the minimum stock level of O+
UPDATE blood_groups SET min_stock_level = 4 WHERE group_name = 'O+';

-- 1.5 DELETE : remove the hospital we just added (no users/requests point to it)
DELETE FROM hospitals WHERE name = 'Rajshahi Medical College Hospital';

-- ======================= 2. FILTERING: WHERE, LIKE, BETWEEN, IN, IS NULL
-- 2.1 Donors from Dhaka who are eligible right now
SELECT full_name, phone FROM donors WHERE city = 'Dhaka' AND is_eligible = TRUE;

-- 2.2 LIKE : donors whose name starts with 'S'
SELECT full_name FROM donors WHERE full_name LIKE 'S%';

-- 2.3 LIKE : staff accounts (email pattern)
SELECT email FROM users WHERE email LIKE 'staff.%';

-- 2.4 BETWEEN : units that expire in the next 14 days
SELECT unit_id, blood_group_id, expiry_date
FROM blood_units
WHERE expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 14;

-- 2.5 IN : donors with an O blood group (group ids 7 and 8)
SELECT full_name, blood_group_id FROM donors WHERE blood_group_id IN (7, 8);

-- 2.6 IS NULL : donors who have never donated
SELECT full_name FROM donors WHERE last_donation_date IS NULL;

-- 2.7 IS NOT NULL + ORDER BY + LIMIT : the 3 most recent donors
SELECT full_name, last_donation_date FROM donors
WHERE last_donation_date IS NOT NULL
ORDER BY last_donation_date DESC LIMIT 3;

-- ======================= 3. AGGREGATION: COUNT, SUM, AVG, MIN, MAX ===
-- 3.1 How many donors do we have?
SELECT COUNT(*) AS total_donors FROM donors;

-- 3.2 Total blood donated (ml), average hemoglobin, min/max volume
SELECT SUM(volume_ml) AS total_ml, ROUND(AVG(hemoglobin), 2) AS avg_hb,
       MIN(volume_ml) AS min_ml, MAX(volume_ml) AS max_ml
FROM donations WHERE status = 'completed';

-- 3.3 Total units requested across all non-cancelled requests
SELECT SUM(units_needed) AS units_requested FROM blood_requests WHERE status <> 'cancelled';

-- ======================= 4. GROUPING: GROUP BY, HAVING =================
-- 4.1 Donors per blood group
SELECT bg.group_name, COUNT(*) AS donors
FROM donors d JOIN blood_groups bg ON bg.blood_group_id = d.blood_group_id
GROUP BY bg.group_name ORDER BY donors DESC;

-- 4.2 HAVING : cities that have more than 1 donor
SELECT city, COUNT(*) AS donors FROM donors GROUP BY city HAVING COUNT(*) > 1;

-- 4.3 Requests per hospital and status
SELECT h.name, r.status, COUNT(*) AS requests, SUM(r.units_needed) AS units
FROM blood_requests r JOIN hospitals h ON h.hospital_id = r.hospital_id
GROUP BY h.name, r.status ORDER BY h.name;

-- 4.4 HAVING : blood groups whose available stock is below their minimum
SELECT bg.group_name, COUNT(bu.unit_id) AS available, bg.min_stock_level
FROM blood_groups bg
LEFT JOIN blood_units bu ON bu.blood_group_id = bg.blood_group_id
     AND bu.status = 'available' AND bu.expiry_date >= CURRENT_DATE
GROUP BY bg.group_name, bg.min_stock_level
HAVING COUNT(bu.unit_id) < bg.min_stock_level;

-- ======================= 5. JOINS =====================================
-- 5.1 INNER JOIN : each request with its hospital and blood group
SELECT r.request_id, h.name AS hospital, bg.group_name, r.units_needed, r.urgency, r.status
FROM blood_requests r
INNER JOIN hospitals h     ON h.hospital_id = r.hospital_id
INNER JOIN blood_groups bg ON bg.blood_group_id = r.blood_group_id
ORDER BY r.request_id;

-- 5.2 LEFT JOIN : every donor with their number of completed donations (0 included)
SELECT d.full_name, COUNT(dn.donation_id) AS completed_donations
FROM donors d
LEFT JOIN donations dn ON dn.donor_id = d.donor_id AND dn.status = 'completed'
GROUP BY d.donor_id, d.full_name ORDER BY completed_donations DESC, d.full_name;

-- 5.3 LEFT JOIN + IS NULL (anti-join) : requests that have no allocation yet
SELECT r.request_id, r.status
FROM blood_requests r
LEFT JOIN request_allocations ra ON ra.request_id = r.request_id
WHERE ra.allocation_id IS NULL;

-- 5.4 RIGHT JOIN : same result as 5.2 but written from the other side
SELECT d.full_name, COUNT(dn.donation_id) AS donations
FROM donations dn RIGHT JOIN donors d ON d.donor_id = dn.donor_id
GROUP BY d.full_name;

-- 5.5 FULL OUTER JOIN : blood groups vs. open requests (shows groups nobody asked for)
SELECT bg.group_name, r.request_id
FROM blood_groups bg
FULL OUTER JOIN blood_requests r ON r.blood_group_id = bg.blood_group_id AND r.status <> 'cancelled'
ORDER BY bg.group_name;

-- 5.6 Junction table (M:N) : which units were given to which request
SELECT r.request_id, h.name AS hospital, bu.unit_id, bg.group_name, bu.expiry_date, ra.status
FROM request_allocations ra
JOIN blood_requests r  ON r.request_id = ra.request_id
JOIN blood_units bu    ON bu.unit_id = ra.unit_id
JOIN blood_groups bg   ON bg.blood_group_id = bu.blood_group_id
JOIN hospitals h       ON h.hospital_id = r.hospital_id
ORDER BY r.request_id, bu.expiry_date;

-- 5.7 Trace a unit back to its donor through the 1:1 link (unit -> donation -> donor)
SELECT bu.unit_id, bu.expiry_date, dn.donation_date, d.full_name AS donor
FROM blood_units bu
JOIN donations dn ON dn.donation_id = bu.donation_id
JOIN donors d     ON d.donor_id = dn.donor_id
ORDER BY bu.unit_id;

-- 5.8 SELF JOIN : pairs of donors from the same city with the same blood group
SELECT a.full_name AS donor_1, b.full_name AS donor_2, a.city, a.blood_group_id
FROM donors a JOIN donors b
  ON a.city = b.city AND a.blood_group_id = b.blood_group_id AND a.donor_id < b.donor_id;

-- 5.9 CROSS JOIN : every hospital paired with every blood group (planning grid)
SELECT h.name, bg.group_name FROM hospitals h CROSS JOIN blood_groups bg LIMIT 10;

-- 5.10 1:1 link users -> donors
SELECT u.email, u.role, d.full_name FROM users u JOIN donors d ON d.user_id = u.user_id;

-- ======================= 6. SUBQUERIES ================================
-- 6.1 Scalar subquery : donors who donated longer ago than the average donor
SELECT full_name, CURRENT_DATE - last_donation_date AS days_since
FROM donors
WHERE CURRENT_DATE - last_donation_date >
      (SELECT AVG(CURRENT_DATE - last_donation_date) FROM donors WHERE last_donation_date IS NOT NULL);

-- 6.2 IN subquery : donors who have at least one rejected donation
SELECT full_name FROM donors
WHERE donor_id IN (SELECT donor_id FROM donations WHERE status = 'rejected');

-- 6.3 NOT EXISTS : donors who were never contacted for any request
SELECT full_name FROM donors d
WHERE NOT EXISTS (SELECT 1 FROM donor_contact_log c WHERE c.donor_id = d.donor_id);

-- 6.4 Correlated subquery : for each blood group, its oldest available unit
SELECT bg.group_name,
       (SELECT MIN(bu.expiry_date) FROM blood_units bu
        WHERE bu.blood_group_id = bg.blood_group_id AND bu.status = 'available') AS oldest_expiry
FROM blood_groups bg ORDER BY bg.group_name;

-- 6.5 Subquery in FROM : hospitals that raised more requests than the average hospital
SELECT t.name, t.total FROM (
    SELECT h.name, COUNT(*) AS total
    FROM blood_requests r JOIN hospitals h ON h.hospital_id = r.hospital_id GROUP BY h.name
) t WHERE t.total > (SELECT AVG(c) FROM (SELECT COUNT(*) AS c FROM blood_requests GROUP BY hospital_id) x);

-- 6.6 ANY / ALL : units that expire later than ALL units of group O+
SELECT unit_id, expiry_date FROM blood_units
WHERE expiry_date > ALL (SELECT expiry_date FROM blood_units WHERE blood_group_id = 7);

-- ======================= 7. SET OPERATIONS ============================
-- 7.1 UNION : every city that has a donor or a hospital
SELECT city FROM donors UNION SELECT city FROM hospitals ORDER BY city;

-- 7.2 INTERSECT : cities that have BOTH a donor and a hospital
SELECT city FROM donors INTERSECT SELECT city FROM hospitals;

-- 7.3 EXCEPT : cities with donors but no hospital
SELECT city FROM donors EXCEPT SELECT city FROM hospitals;

-- ======================= 8. FUNCTIONS (single-row, date, string) ======
-- 8.1 String functions
SELECT UPPER(full_name) AS name_upper, LENGTH(full_name) AS len,
       SUBSTRING(phone FROM 1 FOR 5) AS operator_code, CONCAT(city, ' - ', full_name) AS label
FROM donors LIMIT 5;

-- 8.2 Date functions : age and days since last donation
SELECT full_name, EXTRACT(YEAR FROM AGE(CURRENT_DATE, date_of_birth))::INT AS age,
       CURRENT_DATE - last_donation_date AS days_since_donation
FROM donors ORDER BY age;

-- 8.3 Numeric functions
SELECT ROUND(AVG(hemoglobin), 1) AS avg_hb, CEIL(AVG(volume_ml)) AS ceil_ml, FLOOR(AVG(volume_ml)) AS floor_ml
FROM donations;

-- 8.4 CASE + COALESCE : label stock levels
SELECT group_name, available_units, min_stock_level,
       CASE WHEN available_units = 0 THEN 'EMPTY'
            WHEN available_units < min_stock_level THEN 'LOW'
            ELSE 'OK' END AS stock_state,
       COALESCE(expiring_in_7_days, 0) AS expiring_soon
FROM v_stock_summary ORDER BY group_name;

-- 8.5 Type conversion
SELECT CAST(donation_date AS TEXT) AS d_text, TO_CHAR(donation_date, 'DD Mon YYYY') AS pretty, hemoglobin::INT AS hb_int
FROM donations LIMIT 3;

-- ======================= 9. WINDOW FUNCTIONS (bonus) ==================
-- 9.1 Rank donors by number of donations inside their blood group
SELECT bg.group_name, d.full_name, COUNT(dn.donation_id) AS donations,
       RANK() OVER (PARTITION BY bg.group_name ORDER BY COUNT(dn.donation_id) DESC) AS rank_in_group
FROM donors d
JOIN blood_groups bg ON bg.blood_group_id = d.blood_group_id
LEFT JOIN donations dn ON dn.donor_id = d.donor_id AND dn.status = 'completed'
GROUP BY bg.group_name, d.donor_id, d.full_name ORDER BY bg.group_name, rank_in_group;

-- ======================= 10. VIEWS, FUNCTIONS, PROCEDURES =============
-- 10.1 Views
SELECT * FROM v_stock_summary ORDER BY group_name;
SELECT * FROM v_request_overview ORDER BY request_id;

-- 10.2 Emergency matching for request 5 (AB-), also looking outside the city
SELECT * FROM fn_find_emergency_donors(5, FALSE);

-- 10.3 Eligibility check
SELECT donor_id, full_name, fn_is_donor_eligible(donor_id) AS can_donate FROM donors ORDER BY donor_id;

-- 10.4 Allocate stock to request 3 (O+ x2), oldest expiry first
CALL sp_allocate_units(3);
SELECT * FROM v_request_overview WHERE request_id = 3;

-- 10.5 Cancel it again: units go back to 'available' (trigger), request -> cancelled
CALL sp_cancel_request(3);
SELECT request_id, status FROM blood_requests WHERE request_id = 3;

-- 10.6 Daily housekeeping
CALL sp_refresh_stock();

-- ======================= 11. TRIGGER DEMOS ============================
-- 11.1 90-day rule : this must FAIL (Rahim donated 20 days ago)
-- INSERT INTO donations (donor_id, donation_date, volume_ml, hemoglobin, status)
-- VALUES (1, CURRENT_DATE, 450, 14.0, 'completed');

-- 11.2 A valid donation: Habib is eligible. The trigger creates the blood unit
--      and updates his last_donation_date.
INSERT INTO donations (donor_id, donation_date, volume_ml, hemoglobin, status)
VALUES (12, CURRENT_DATE, 450, 14.0, 'completed');
SELECT unit_id, blood_group_id, collected_date, expiry_date, status FROM blood_units ORDER BY unit_id DESC LIMIT 1;
SELECT full_name, last_donation_date, is_eligible FROM donors WHERE donor_id = 12;

-- 11.3 Stock alerts opened/closed automatically
SELECT * FROM stock_alerts ORDER BY alert_id;
