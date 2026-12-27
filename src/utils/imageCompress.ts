/**
 * 在前端使用 Canvas 自動壓縮圖片並輸出為 JPEG Data URL，
 * 使用 URL.createObjectURL 避免大圖直接轉 Base64 造成手機記憶體過載。
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 720,
  quality = 0.65
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('圖片格式解析失敗'));
      image.src = objectUrl;
    });

    let { width, height } = img;
    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('瀏覽器不支援 Canvas 圖片壓縮');
    }
    ctx.drawImage(img, 0, 0, width, height);

    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * 壓縮圖片並輸出為 JPEG Blob，適合直接透過 FormData 上傳至 Cloudinary。
 * 預設最長邊 1280px、JPEG 品質 0.8。
 */
export async function compressImageToBlob(
  file: File,
  maxDimension = 1280,
  quality = 0.8
): Promise<Blob> {
  const dataUrl = await compressImageToDataUrl(file, maxDimension, quality);
  const res = await fetch(dataUrl);
  return res.blob();
}
