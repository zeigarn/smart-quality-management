-- How many parts the lot had when the inspection started. A plan can ask for more samples than that, and then every
-- part is measured. Inspections from before this version have no number and keep the samples of their plan.
alter table inspection add column parts_available integer check (parts_available > 0);

-- "20.00" and "20" are the same number, but the first one was measured more exactly. Null if nobody has said it.
alter table measurement add column decimals smallint,
  add constraint measurement_decimals_fit_the_value
    check (decimals is null
           or (numeric_value is not null and decimals between 0 and 4 and numeric_value = round(numeric_value, decimals)));
