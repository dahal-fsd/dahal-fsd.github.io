# DahalFlix

A static YouTube and Stremio dashboard for use while parked. No build, API keys, or backend are required.

## Preview locally

Run `python3 -m http.server 8726 --bind 127.0.0.1` in this directory and open http://127.0.0.1:8726/. Use HTTP so YouTube receives a referring origin.

## Publish on GitHub Pages

Push these files to the root of a GitHub repository on `main`. Under **Settings → Pages**, choose **Deploy from a branch**, select **main** and **/(root)**, then save. Use the URL GitHub displays. All local assets use relative paths.

Edit `catalog.js` to change the curated selections. The first four movies need trailers and matching `assets/<IMDb ID>.jpg` backdrops. Search filters these selections and accepts YouTube and Stremio Web links.

Both services open in the same player dialog by default. Stremio Web handles sign-in, source selection and playback. Some formats require [Stremio Service](https://blog.stremio.com/using-stremio-service/).

To use a local Stremio Service, open Stremio on the computer running the service and allow the browser’s device access prompt. If the first request timed out, close and reopen the player. In Stremio, check **Settings → Streaming** for the server status. The local address refers to the device running the browser. Other devices do not automatically use this computer's service.

## Stremio sign-in

Choose **Stremio → Log in** to open Stremio's own login form. On smaller screens, scroll down inside the player for email and password. If the form or provider popup fails, select **Log in directly**. To keep using that browser session, enable the same-tab option on the Stremio page. DahalFlix saves only that preference. It does not collect your credentials.

Artwork comes from [MetaHub](https://images.metahub.space/) via Stremio Cinemeta. Video thumbnails and embeds come from YouTube. Artwork and trademarks belong to their respective owners. Inter is included under the [SIL Open Font License](assets/inter-LICENSE.txt).
