# Estimate Generator

Open the browser editor by running `python3 -m http.server 8000` in this directory and visiting http://localhost:8000.

Enter the business and client names, then describe the scope of work. The default estimate shows one manually entered total. Enter 0 for no-charge work. To show a price for each task, enable **Itemize pricing**. The editor adds the amounts and includes them in the preview and downloaded PDF. Switching modes preserves the amounts entered in each mode.

Use the arrows or drag rows to change task order. On small screens, switch between **Edit** and **Preview**. Choose **Download PDF** in the preview to export the estimate.

The editor saves the business profile and current draft in this browser. Starting a new estimate replaces the draft and keeps the business profile. Choose **Save to history** to keep an editable estimate before starting another. Saving again updates the same entry. Under **Saved estimates**, **Open** restores the quote with its original business details. **Duplicate** starts a separate draft with today's date, a new estimate number, and the current business profile. Clearing site data removes the profile, draft, and saved estimates.

Inside **Saved estimates**, choose **Download backup** to export history, including the business details stored with each estimate. **Restore from file** adds missing estimates from a backup and keeps local versions when the same estimate already exists. To include an active draft, save it to history before exporting. The JSON file contains client and pricing details in plain text.

Run `npm run check` for JavaScript syntax checks and the PDF tests.
