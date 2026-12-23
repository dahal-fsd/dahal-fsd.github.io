# DahalFlix

A static YouTube and Stremio dashboard for use while parked. No build, API keys, or backend are required.

## Preview locally

Run `python3 -m http.server 8726 --bind 127.0.0.1` in this directory and open http://127.0.0.1:8726/. Use HTTP so YouTube receives a referring origin.

## Publish on GitHub Pages

Push these files to the root of a GitHub repository on `main`. Under **Settings → Pages**, choose **Deploy from a branch**, select **main** and **/(root)**, then save. Use the URL GitHub displays. All local assets use relative paths.

Edit `catalog.js` to change the curated selections. The first four movies need trailers and matching `assets/<IMDb ID>.jpg` backdrops. Search filters these selections and accepts YouTube and Stremio Web links.

Both services open in the same player dialog. Stremio Web handles sign-in, source selection and playback. If the browser blocks embedded playback or sign-in, use **Open in Stremio**. Some formats require [Stremio Service](https://blog.stremio.com/using-stremio-service/).

Artwork comes from [MetaHub](https://images.metahub.space/) via Stremio Cinemeta. Video thumbnails and embeds come from YouTube. Artwork and trademarks belong to their respective owners. Inter is included under the [SIL Open Font License](assets/inter-LICENSE.txt).
