# New Beginning International School timetable

The student site loads the published weekly timetable from `docs/timetable.json`. It opens on class 9A. Each device stores its own display preferences. Open pages check for updates every minute while visible and when brought back into view.

## Preview on this computer

From this repository, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs`. Open `http://127.0.0.1:8000/`. Stop the preview with Ctrl+C.

## Publish after approval

Use a new public GitHub Free repository for this student package. Push this repository to its main branch. In **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, **main**, and **/docs**. Select **Save**. GitHub provides the public website address in **Settings → Pages**. The repository owner controls publication through GitHub permissions.

## Update the timetable

From the private administrator application, export the reviewed student timetable. Keep the downloaded export outside this repository. With Node.js 22.12 or newer, run the following inside this repository. Replace the example file path with the downloaded file.

```sh
node update.mjs "/path/to/timetable.json"
git diff --stat
git add docs/timetable.json
git commit -m "Publish reviewed school timetable"
git push origin main
```

GitHub Pages redeploys the updated branch. Share the same Pages address after each update. The build packages plain static files. OCR, private backups and original photos belong in the private administrator application.
