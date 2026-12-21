# YouTube uploads

`upload.py` puts a video on Hayden's channel through the YouTube Data API, run on the PC (by hand or from a
Remote Control session), so an upload doesn't need anyone at YouTube Studio. Secrets stay on the PC in
`C:\Users\hggru\Projects\youtube_uploader` (`client_secret.json`, `token.json`), never in this repo.

One-time setup (Hayden, in Google Cloud console, signed in as the channel's Google account):
1. Create a project, enable **YouTube Data API v3**.
2. OAuth consent screen (Google Auth Platform): External, app name, your email; add yourself as a test user,
   then **Publish app** (In production) so the sign-in doesn't expire after 7 days.
3. Clients > Create client > **Desktop app**; download the JSON as `client_secret.json` into the folder above.
4. At the PC: `pip install -r requirements.txt`, then `python upload.py --login` and sign in.
5. To allow Public uploads, request the API audit: https://support.google.com/youtube/contact/yt_api_form
   Until then YouTube keeps API uploads Private; flip them to Public in the YouTube app.
