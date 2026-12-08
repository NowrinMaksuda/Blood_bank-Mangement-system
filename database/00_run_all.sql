-- Run everything in the right order from psql:
--     cd database
--     psql -U postgres -d bloodbridge -f 00_run_all.sql
-- (Create the empty database first:  CREATE DATABASE bloodbridge;)
\i 01_schema.sql
\i 02_functions.sql
\i 03_triggers.sql
\i 04_sample_data.sql
\i 07_firebase_auth.sql
