# Smart Expense Tracker

A responsive browser app using Supabase Authentication and PostgreSQL as a cloud database.

## Features
- Fixed project budget of ₹10,000 (not editable in the UI)
- Income and expense transactions
- Food, Travel, Education, Shopping, Bills, Health, Entertainment, Other, Salary, Allowance and Refund categories
- Optional descriptions default to "No description"
- Balance = fixed budget + income - expenses
- Insufficient-funds warning for an expense larger than the available balance
- Search, delete, reset history and category-wise doughnut chart
- Supabase authentication and row-level security (RLS)

## Cost and account notes
Supabase advertises a Free plan with a 500 MB database quota and other usage limits. Free projects may pause after a week of inactivity. Review current terms at https://supabase.com/pricing before creating a project. This is not an AWS deployment; it is a no-card-oriented alternative for a real cloud database. Signup requirements can vary, and do not upgrade or add billing details if you want to avoid payment methods.

AWS Educate gives free learning labs, but it does not automatically give you a persistent personal AWS account or unrestricted access to all AWS services. If your faculty requires AWS specifically, use an instructor-provided AWS Academy Learner Lab and adapt the backend to the services allowed there.

## Setup

### 1. Create a Supabase project
1. Open https://supabase.com/ and create an account using an available sign-in method.
2. Create a project on the Free plan only.
3. Do not upgrade or add billing details.
4. In Project Settings / API, copy the Project URL and the anon/public key. Do NOT use the `service_role` key.

### 2. Create the table and security policies
1. Open the Supabase project dashboard.
2. Open SQL Editor and create a new query.
3. Paste all content from `schema.sql` and run it.
4. Confirm that the `transactions` table exists and RLS is enabled.

### 3. Configure the frontend
Open `script.js` and replace:
- `PASTE_YOUR_SUPABASE_PROJECT_URL_HERE`
- `PASTE_YOUR_SUPABASE_ANON_PUBLIC_KEY_HERE`

Use the Project URL and anon/public key from your own project. The anon/public key is designed for browser use when RLS is correctly configured. Never place a service-role key in frontend code.

### 4. Run in Visual Studio Code
1. Open the `SmartExpenseTracker` folder in VS Code.
2. Install the **Live Server** extension if you do not already have it.
3. Right-click `index.html` and choose **Open with Live Server**.
4. Create an account using an email and password, then sign in. If email confirmation is enabled, confirm the email first.
5. Add an income transaction, then add expenses. Refresh the page to verify that history persists in the cloud database.

You can also run a simple local server from the folder using Python:
`python -m http.server 8000`
Then open `http://localhost:8000`.

## Testing checklist
- Sign up and sign in.
- Add an income and confirm balance increases.
- Add an expense and confirm balance decreases.
- Attempt an expense larger than available balance; it should be rejected with a warning.
- Leave description empty; it should save as `No description`.
- Search, delete a transaction and reset history.
- Refresh the browser; data should remain.
- Create a second test account and confirm it cannot see the first account's transactions.

## Architecture
Browser (HTML/CSS/JS) → Supabase Auth → PostgreSQL `transactions` table with RLS. Chart.js renders the category chart in the browser.

## Limitations
- The fixed budget is a frontend project constant; changing it requires editing `script.js`.
- This version does not implement recurring transactions, export, or multi-month budgeting.
- The browser app depends on internet access for Supabase and the CDN libraries.
- The app uses the current total history for the summary, not a date-filtered monthly budget.
