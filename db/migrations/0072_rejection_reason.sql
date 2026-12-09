-- Why a finalist was moved to the Rejected List (Finalists page). Required by
-- the API whenever decision = 'rejected'; cleared when the decision changes
-- to anything else or the student is sent back to the committee.
alter table committee_decisions add column if not exists rejection_reason text;
