# Quickstart: Admin Dashboard

Prerequisites: Postgres is up, `npm run dev` is serving `http://localhost:3000`, and the egress worker is serving `http://localhost:3001`. `EGRESS_ORIGIN` points at egress. `EGRESS_AUTH` matches on web and egress. `EGRESS_SEAL_SECRET` is set only for egress. Apply `packages/db/sql/0004_admin_dashboard.sql`. Sign in as the local test teacher.

## Admin list

1. Set that account's privilege to `teatime_admin`.
2. Open Admin.
3. Confirm the account is listed as Teatime admin and no key is on the page.
4. Confirm a teacher account is not offered the Admin link.

## One key choice

1. Give a second account privilege School manager and a school name.
2. On School, replace the organizational key with a temporary provider key. Confirm the field empties and the key is not shown again.
3. As admin, set that school's organizational access to Active.
4. Sign in as a teacher in that school. On the report-card tool, confirm the key choice is Organizational. Switch to Personal. Open chat and confirm it already says Personal. Switch chat back to Organizational and confirm the report-card tool followed.

## Failure flag

1. With organizational mode on, run a written request that the provider rejects three times, or temporarily seal a key the provider will reject.
2. After one and two failures, School shows no flag.
3. After the third, School shows "The organizational key is failing." and still does not show the key.
4. Replace the key with a working one and complete one written run. The flag is gone.

## Audit and assignment

1. Change a privilege, add a teacher, rotate the key, and assign a named tool to "science" and "7".
2. Open the audit page. Each action shows the time, the actor, and the target. The rotation line does not contain the key. No line contains a prompt.
3. Sign in as a grade 7 science teacher at that school and confirm the tool is listed. Sign in as a grade 8 teacher at that school and confirm it is not.
4. Open the tool. The page says it does not have a form yet.

## Personal path still personal

1. Switch to Personal and send a chat message. The request still leaves the browser and does not go through egress.
