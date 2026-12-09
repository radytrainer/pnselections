-- The student's BacII (national Grade 12 exam) result, set from the Finalists
-- page. A-E are passing grades; F = fail. Null = not entered yet.
alter table students add column if not exists bac_ii_grade text
  check (bac_ii_grade in ('A','B','C','D','E','F'));
