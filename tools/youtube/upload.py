"""Uploads a video to Hayden's YouTube channel with the YouTube Data API, so a trailer can go up without anyone
at the PC's upload page (Hayden, Dec 21: "I want it to be possible from anywhere").

The secrets never live in the repo. They sit in a folder on the PC (default C:\\Users\\hggru\\Projects\\youtube_uploader,
or YT_UPLOADER_DIR):
  client_secret.json  the OAuth "Desktop app" client Hayden downloads from Google Cloud
  token.json          written by `--login` after Hayden signs in once; holds the refresh token

  python upload.py --login                                   (once, at the PC: opens Google's sign-in page)
  python upload.py VIDEO --title "..." [--description-file F] [--tags a,b] [--privacy private|unlisted|public]

Until Google audits the Cloud project, YouTube locks API uploads to Private whatever --privacy says, so the
script reports the privacy YouTube actually gave the video.
"""
import argparse, os, sys
from pathlib import Path

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

# Upload only: the narrowest scope that can post a video.
SCOPES = ["https://www.googleapis.com/auth/youtube.upload"]
HOME = Path(os.environ.get("YT_UPLOADER_DIR", r"C:\Users\hggru\Projects\youtube_uploader"))


def creds(login=False):
    token = HOME / "token.json"
    c = Credentials.from_authorized_user_file(str(token), SCOPES) if token.exists() else None
    if c and c.expired and c.refresh_token:
        c.refresh(Request())
    if not c or not c.valid:
        if not login:
            sys.exit("No valid token: run `python upload.py --login` at the PC first.")
        flow = InstalledAppFlow.from_client_secrets_file(str(HOME / "client_secret.json"), SCOPES)
        # A local redirect on a random port; the browser comes back to this script after the sign-in.
        c = flow.run_local_server(port=0, access_type="offline", prompt="consent")
    token.write_text(c.to_json())
    return c


def main():
    a = argparse.ArgumentParser()
    a.add_argument("video", nargs="?")
    a.add_argument("--login", action="store_true")
    a.add_argument("--title")
    a.add_argument("--description-file")
    a.add_argument("--tags", default="")
    a.add_argument("--privacy", default="public", choices=["private", "unlisted", "public"])
    a.add_argument("--category", default="20")  # 20 is Gaming.
    o = a.parse_args()
    c = creds(o.login)
    if o.login and not o.video:
        print("Signed in; token saved in", HOME)
        return
    if not o.video or not o.title:
        sys.exit("Give a video file and --title.")
    desc = Path(o.description_file).read_text(encoding="utf-8") if o.description_file else ""
    yt = build("youtube", "v3", credentials=c)
    body = {"snippet": {"title": o.title, "description": desc, "categoryId": o.category,
                        "tags": [t for t in o.tags.split(",") if t]},
            "status": {"privacyStatus": o.privacy, "selfDeclaredMadeForKids": False}}
    # Resumable, in 8 MB chunks, so a dropped connection resumes instead of starting again.
    req = yt.videos().insert(part="snippet,status", body=body,
                             media_body=MediaFileUpload(o.video, chunksize=8 << 20, resumable=True))
    res = None
    while res is None:
        status, res = req.next_chunk()
        if status:
            print(f"{int(status.progress() * 100)}%")
    print("Uploaded: https://youtu.be/" + res["id"], "privacy:", res["status"]["privacyStatus"])


if __name__ == "__main__":
    main()
