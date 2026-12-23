# DahalFlix

A static YouTube and Stremio dashboard for use while parked. No build, API keys, or backend are required.

## Preview locally

Run `python3 -m http.server 8726 --bind 127.0.0.1` in this directory and open http://127.0.0.1:8726/. Use HTTP so YouTube receives a referring origin.

## Publish on GitHub Pages

Push these files to the root of a GitHub repository on `main`. Under **Settings → Pages**, choose **Deploy from a branch**, select **main** and **/(root)**, then save. Use the URL GitHub displays. All local assets use relative paths.

Edit `catalog.js` to change the curated selections. The first four movies need trailers and matching `assets/<IMDb ID>.jpg` backdrops. Search filters these selections and accepts YouTube and Stremio Web links.

Both services open in the same player dialog by default. Stremio Web handles sign-in, source selection and playback. Some formats require [Stremio Service](https://blog.stremio.com/using-stremio-service/).

## Stremio playback

Select **Playback options** on the Stremio page or in the player, then choose a mode for this browser.

- **This computer** uses Stremio Service on the computer running the browser. Allow local network access when prompted, including after reopening the player.
- **Paired server** uses a separate copy of Stremio Web on the home gateway. Check the hostname before signing in and confirm the streaming server if prompted. This requires the paired gateway and Stremio Service to be running. The gateway validates the paired session for both the player and the conversion requests. This deployment supports HTTPS sources and limits converted video to 1280 pixels wide and audio to stereo.
- **Standard** opens web.stremio.com with its current settings. The **Open in Stremio** link also opens the official site.

After switching modes, select the stream again. Check **Settings → Streaming** in Stremio for server status. Expired links, provider access restrictions and sources requiring DRM can still prevent playback. The paired gateway runs on the home computer separately from this static site.

## YouTube playback while parked

Use the controls below the video to start over, jump ten seconds, pause, change speed or enter fullscreen. YouTube handles captions and quality. If the connection drops, wait for it to return and tap **Retry** if playback stalls.

A blue line marks partially watched videos. Reopen a video in the same browser to resume near the saved position. DahalFlix keeps up to 40 video IDs, positions and durations in local storage. **Start over** clears the current position. Stremio manages its own viewing history. Vehicle playback restrictions still apply.

## Stremio sign-in

Choose **Stremio → Log in** to open Stremio's own login form. On smaller screens, scroll down inside the player for email and password. If the form or provider popup fails, select **Log in directly**. To keep using that browser session, enable the same-tab option on the Stremio page. DahalFlix saves that preference and does not collect your Stremio credentials.

Artwork comes from [MetaHub](https://images.metahub.space/) via Stremio Cinemeta. Video thumbnails and embeds come from YouTube. Artwork and trademarks belong to their respective owners. Inter is included under the [SIL Open Font License](assets/inter-LICENSE.txt).
