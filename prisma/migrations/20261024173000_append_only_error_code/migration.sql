-- Use the generic raise_exception SQLSTATE (P0001) for append-only violations.
-- The previous 'restrict_violation' (23001) is an integrity-constraint class code that Prisma
-- reports as "Foreign key constraint violated", which hid the real reason.
CREATE OR REPLACE FUNCTION "forbid_row_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only: % is not allowed', TG_TABLE_NAME, TG_OP;
END;
$$;
