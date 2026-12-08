-- BloodBridge integrity improvement
-- Run this on an existing database after checking for duplicate active allocations.
-- It prevents one blood bag from being assigned to more than one open request.
DO $$
BEGIN
  IF EXISTS (
    SELECT unit_id
    FROM request_allocations
    WHERE status IN ('reserved', 'issued')
    GROUP BY unit_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate active allocations exist. Review request_allocations before applying this migration.';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_allocation_per_unit
  ON request_allocations (unit_id)
  WHERE status IN ('reserved', 'issued');
