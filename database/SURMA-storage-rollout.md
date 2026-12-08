# SURMA private storage rollout
Status: staged, NOT activated. Target project: icdbowlocgwbksstritz. Do not apply to MATES. Existing voting tables and policies are not modified.

1. Grant the connected Supabase integration access to the SURMA project and verify the project reference. Review existing schema for collisions.
2. Review database/surma-private-storage-setup.sql, take a database backup, and apply the additive schema in the correct project. Verify the four policies, RLS, grants and security advisors.
3. Test with two dedicated ordinary, non-anonymous test accounts A and B: A inserts an item without specifying user_id; B cannot select, edit or delete A's item, even with its ID; B cannot insert with A's user_id; A cannot change ownership; anon cannot select or write. Confirm both accounts can independently create/edit/delete their own test items. Verify a stale revision update returns no row. Do not use real user data in tests.
4. Only after passing those checks, set ENABLED to true in assets/surma-cloud-config.js. Deploy and test from two browsers. A signed-in account must be able to read its own saved items in both browsers; signing out must clear the view; changing accounts must not reveal the previous user's items.
5. The Cloud Workspace is a separate account-owned text record editor. Legacy Pinboard, To-Do, Documents and Meetings remain local. Import selected records only after explicitly confirming ownership; local data is never removed or overwritten. Imported records have stable source keys to avoid duplicate imports. No automated local/cloud merge, binary file migration, meeting joining links or separate passcode migration is implemented. Do not treat imported notes or document text as sanitised: users must review their contents before upload.
6. Next: switch each original tool to the cloud data adapter with explicit import, conflict resolution, offline semantics and account-switch tests. Integrate account-owned records into dashboard/calendar before retiring local summaries.

Rollback: disable ENABLED and redeploy. Do not drop the table or delete saved cloud records. Existing tools remain functional.
