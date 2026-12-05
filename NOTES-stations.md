# Stations build notes (worktree /workspace/gravcap-stations/app, branch `stations`, NOT deployed)

Done (commit b4aadff):
- Prep videos: every seeded step (81) has a default YouTube video, verified via oEmbed 2026-11-26 (src/data/prepSeed.js DEFAULT_VIDEOS / VIDEO_PLAN).
- Owner-only editing in BACK OFFICE: /prep-recipes.html (sidebar "Prep Recipes & Videos"). Replace = upload MP4/MOV or YouTube link (re-checked with YouTube), Remove, Use the default.
  API /api/prep/* role admin. Prep Station has play routes only (/api/pstation/videos/:id, /api/mstation/videos/:id). Test: test/stations-videos.test.js.
- Uploads: D1 1 MiB chunks (40 MB/clip, 400 MB total) unless an R2 binding PREP_VIDEOS exists (then 150 MB/clip, multipart). Range streaming for iPad Safari.
- CSP: frame-src youtube-nocookie, img-src i.ytimg.com, media-src self. Station pages get camera=(self).
- Prep Station UI: /station/prep (public/station/prep.html, js/prep-station.js): today's list, steps with Video buttons, cooling/scale/yield, labels (Code 128, decodes) on 62x90 mm DK-4205, ad hoc label.
- QA: qa/stations_video_shots.py against wrangler dev :8795 --persist-to /workspace/gravcap-stations-qa-state; shots in /workspace/gravcap-backoffice/qa/stations-video/.

Still to do: Manager Station UI (sign-in/idle lock, schedule, approvals, receiving, HR, shelf counts), camera barcode scanning UI,
inventory screens, owner Stations admin (device enroll/QR, station access, locations/tags), merge with POS work (main has 0011 migration + drinks test fix), deploy.
