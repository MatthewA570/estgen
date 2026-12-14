# Estimate Generator

[Open Estimate Generator](https://matthewa570.github.io/estgen/) · [Download offline HTML](https://github.com/MatthewA570/estgen/releases/latest/download/estimate-generator.html)

Open the web app in your browser, including Safari on iPad. For offline use on a desktop or laptop, download `estimate-generator.html` and open it in your browser. You can share that single file. It includes the app, styles, fonts, and images.

Saved estimates live in the browser. Before switching from the hosted app to the standalone file or moving the file, use **Download backup** and restore it in the new copy if needed. Browsers can handle storage for local files differently.

Enter the business and client names, then describe the scope of work. The default estimate shows one manually entered total. Enter 0 for no-charge work. To show a price for each task, enable **Itemize pricing**. The editor adds the amounts and includes them in the preview and downloaded PDF. Switching modes preserves the amounts entered in each mode.

Use the arrows or drag rows to change task order. On small screens, switch between **Edit** and **Preview**. Choose **Download PDF** in the preview to export the estimate.

The editor saves the business profile and current draft in this browser. Starting a new estimate replaces the draft and keeps the business profile. Choose **Save to history** to keep an editable estimate before starting another. Saving again updates the same entry. Under **Saved estimates**, **Open** restores the quote with its original business details. **Duplicate** starts a separate draft with today's date, a new estimate number, and the current business profile. Clearing site data removes the profile, draft, and saved estimates.

Inside **Saved estimates**, choose **Download backup** to export history, including the business details stored with each estimate. **Restore from file** adds missing estimates from a backup and keeps local versions when the same estimate already exists. To include an active draft, save it to history before exporting. The JSON file contains client and pricing details in plain text.

## Development

Open `index.html` with the project files in their original folders, or run `python3 -m http.server 8000` and visit http://localhost:8000.

Run `npm run check` for JavaScript syntax checks and tests. Run `npm run build:standalone` to rebuild `dist/estimate-generator.html` for a release.
