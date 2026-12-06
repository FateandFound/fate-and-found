# Contact enquiry email setup

The website contact form uses EmailJS to deliver customer enquiries to **Fateandfound1@gmail.com** through a connected Gmail account.

## One-time EmailJS setup

1. Create an account at https://www.emailjs.com/ using Fateandfound1@gmail.com.
2. In Email Services, add a Gmail service and connect the Fateandfound1@gmail.com inbox. Complete Google's authorisation prompt.
3. In Email Templates, create a template with:
   - **To Email:** `{{to_email}}`
   - **From Name:** `Fate & Found website`
   - **Reply-To:** `{{reply_to}}`
   - **Subject:** `New website enquiry: {{enquiry_type}}`
   - **Message body:** include `{{from_name}}`, `{{reply_to}}`, `{{enquiry_type}}`, and `{{message}}`.
4. Save the service and template. Copy the Service ID, Template ID and Public Key.
5. In GitHub, open the repository Settings → Secrets and variables → Actions. Add these three repository secrets:
   - `NEXT_PUBLIC_EMAILJS_SERVICE_ID`
   - `NEXT_PUBLIC_EMAILJS_TEMPLATE_ID`
   - `NEXT_PUBLIC_EMAILJS_PUBLIC_KEY`
6. Merge the contact-form pull request after the secrets have been added. The deployment workflow will use them when it builds the site.

## EmailJS protection

In EmailJS, restrict allowed origins to the Fate & Found website domain and enable its rate limiting / abuse protections. Do not add Gmail passwords or private credentials to GitHub or website code.

## Test

After deployment, submit a test enquiry from the live Contact form. Confirm it arrives at Fateandfound1@gmail.com and use Reply to verify the reply-to address is the customer's email. Check Spam if it does not appear in the inbox.
