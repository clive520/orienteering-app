# Cloudinary 圖片刪除代理（Cloudflare Worker）部署說明

此 Worker 用於在網頁刪除照片時，安全地使用 Cloudinary `API Secret` 同步刪除 Cloudinary 伺服器上的原圖檔案（免費方案每日 10 萬次請求，不需綁定信用卡）。

## 部署步驟

1. 進入此資料夾並登入 Cloudflare（會開啟瀏覽器授權）：
   ```powershell
   cd D:\Antigravity\定向越野\cloudflare-worker
   npx wrangler login
   ```

2. 設定 3 個機密環境變數（從 Cloudinary Dashboard 與 `.env.local` 複製）：
   ```powershell
   npx wrangler secret put CLOUDINARY_API_KEY
   npx wrangler secret put CLOUDINARY_API_SECRET
   npx wrangler secret put FIREBASE_WEB_API_KEY
   ```
   *(註：`FIREBASE_WEB_API_KEY` 即 `D:\Antigravity\定向越野\.env.local` 中的 `VITE_FIREBASE_API_KEY`)*

3. 部署 Worker：
   ```powershell
   npx wrangler deploy
   ```
   部署成功後會得到一個網址，例如：`https://orienteering-photo-delete.<你的帳號>.workers.dev`

4. 將該網址填入 `D:\Antigravity\定向越野\.env.local`：
   ```env
   VITE_PHOTO_DELETE_WORKER_URL=https://orienteering-photo-delete.<你的帳號>.workers.dev
   ```
   接著重新 `npm run build` 並 `firebase deploy --only hosting` 即可！
