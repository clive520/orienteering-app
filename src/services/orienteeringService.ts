import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { OrienteeringMap, OrienteeringRun } from '../types';
import {
  compressImageToBlob,
  compressImageToDataUrl,
} from '../utils/imageCompress';

const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '';
const CLOUDINARY_UPLOAD_PRESET =
  import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '';
const PHOTO_DELETE_WORKER_URL =
  import.meta.env.VITE_PHOTO_DELETE_WORKER_URL || '';

const MAPS_COLLECTION = 'orienteering_maps';
const RUNS_COLLECTION = 'orienteering_runs';
const PHOTOS_COLLECTION = 'orienteering_photos';

export interface OrienteeringPhotoDoc {
  id: string;
  mapId: string;
  runId: string;
  checkpointId: string;
  userUid: string;
  userName: string;
  imageUrl?: string;
  cloudinaryPublicId?: string;
  dataUrl?: string;
  createdAtMs: number;
}

function requireDb() {
  if (!db) throw new Error('Firebase Firestore 尚未設定');
  return db;
}

export async function listAllMaps(): Promise<OrienteeringMap[]> {
  const firestore = requireDb();
  const q = query(
    collection(firestore, MAPS_COLLECTION),
    orderBy('createdAtMs', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ ...(d.data() as Omit<OrienteeringMap, 'id'>), id: d.id }));
}

export async function listMapsByOwner(ownerUid: string): Promise<OrienteeringMap[]> {
  const firestore = requireDb();
  const q = query(
    collection(firestore, MAPS_COLLECTION),
    where('ownerUid', '==', ownerUid)
  );
  const snap = await getDocs(q);
  const list = snap.docs.map((d) => ({
    ...(d.data() as Omit<OrienteeringMap, 'id'>),
    id: d.id,
  }));
  return list.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function getMapById(mapId: string): Promise<OrienteeringMap | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, MAPS_COLLECTION, mapId));
  if (!snap.exists()) return null;
  return { ...(snap.data() as Omit<OrienteeringMap, 'id'>), id: snap.id };
}

export async function saveMap(map: OrienteeringMap): Promise<void> {
  const firestore = requireDb();
  const docRef = doc(firestore, MAPS_COLLECTION, map.id);
  const { id: _id, ...payload } = map;
  await setDoc(docRef, payload);
}

export async function deleteMap(mapId: string): Promise<void> {
  const firestore = requireDb();
  // 先清空該地圖底下的所有照片（趁地圖文件尚存在，Firestore 規則可驗證建立者權限）
  await deleteAllPhotosForMap(mapId);
  await deleteDoc(doc(firestore, MAPS_COLLECTION, mapId));
}

export async function saveRun(run: OrienteeringRun): Promise<void> {
  const firestore = requireDb();
  const docRef = doc(firestore, RUNS_COLLECTION, run.id);
  const { id: _id, ...payload } = run;
  await setDoc(docRef, payload);
}

export async function updateRun(
  runId: string,
  partial: Partial<Omit<OrienteeringRun, 'id'>>
): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, RUNS_COLLECTION, runId), partial);
}

export async function getRunById(runId: string): Promise<OrienteeringRun | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, RUNS_COLLECTION, runId));
  if (!snap.exists()) return null;
  return { ...(snap.data() as Omit<OrienteeringRun, 'id'>), id: snap.id };
}

export async function getCompletedRunsByUser(
  userUid: string
): Promise<OrienteeringRun[]> {
  const firestore = requireDb();
  const q = query(
    collection(firestore, RUNS_COLLECTION),
    where('userUid', '==', userUid)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({
      ...(d.data() as Omit<OrienteeringRun, 'id'>),
      id: d.id,
    }))
    .filter((r) => r.status === 'completed' || r.status === 'flagged_speed')
    .sort((a, b) => (b.completedAtMs || 0) - (a.completedAtMs || 0));
}

export async function getRunsByMap(mapId: string): Promise<OrienteeringRun[]> {
  const firestore = requireDb();
  const q = query(
    collection(firestore, RUNS_COLLECTION),
    where('mapId', '==', mapId)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    ...(d.data() as Omit<OrienteeringRun, 'id'>),
    id: d.id,
  }));
}

export async function getActiveRunForUser(
  mapId: string,
  userUid: string
): Promise<OrienteeringRun | null> {
  const firestore = requireDb();
  const q = query(
    collection(firestore, RUNS_COLLECTION),
    where('mapId', '==', mapId),
    where('userUid', '==', userUid),
    where('status', '==', 'in_progress')
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const first = snap.docs[0];
  return { ...(first.data() as Omit<OrienteeringRun, 'id'>), id: first.id };
}

/**
 * 壓縮照片並上傳：
 * - 若已設定 Cloudinary（VITE_CLOUDINARY_CLOUD_NAME / VITE_CLOUDINARY_UPLOAD_PRESET），上傳至 Cloudinary 並於 Firestore 只存網址。
 * - 否則自動退回壓縮存於 Firestore `orienteering_photos` 集合。
 */
export async function uploadCheckpointPhoto(
  mapId: string,
  runId: string,
  checkpointId: string,
  userUid: string,
  userName: string,
  file: File
): Promise<string> {
  const firestore = requireDb();
  const photoId = `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (CLOUDINARY_CLOUD_NAME && CLOUDINARY_UPLOAD_PRESET) {
    const blob = await compressImageToBlob(file, 1280, 0.8);
    const formData = new FormData();
    formData.append('file', blob, `${photoId}.jpg`);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
    formData.append('folder', `orienteering/${mapId}`);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(
        CLOUDINARY_CLOUD_NAME
      )}/image/upload`,
      { method: 'POST', body: formData }
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Cloudinary 上傳失敗 (${res.status}): ${errText}`);
    }
    const json = (await res.json()) as {
      secure_url?: string;
      public_id?: string;
    };
    if (!json.secure_url) {
      throw new Error('Cloudinary 未回傳圖片網址');
    }

    await setDoc(doc(firestore, PHOTOS_COLLECTION, photoId), {
      mapId,
      runId,
      checkpointId,
      userUid,
      userName,
      imageUrl: json.secure_url,
      ...(json.public_id ? { cloudinaryPublicId: json.public_id } : {}),
      createdAtMs: Date.now(),
    });
    return photoId;
  }

  // Fallback：未設定 Cloudinary 時暫存於 Firestore
  const dataUrl = await compressImageToDataUrl(file, 720, 0.65);
  await setDoc(doc(firestore, PHOTOS_COLLECTION, photoId), {
    mapId,
    runId,
    checkpointId,
    userUid,
    userName,
    dataUrl,
    createdAtMs: Date.now(),
  });
  return photoId;
}

export async function getPhotosByMap(mapId: string): Promise<OrienteeringPhotoDoc[]> {
  const firestore = requireDb();
  const q = query(
    collection(firestore, PHOTOS_COLLECTION),
    where('mapId', '==', mapId)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({
      ...(d.data() as Omit<OrienteeringPhotoDoc, 'id'>),
      id: d.id,
    }))
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function getPhotosByRun(runId: string): Promise<OrienteeringPhotoDoc[]> {
  const firestore = requireDb();
  const q = query(
    collection(firestore, PHOTOS_COLLECTION),
    where('runId', '==', runId)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({
      ...(d.data() as Omit<OrienteeringPhotoDoc, 'id'>),
      id: d.id,
    }))
    .sort((a, b) => a.createdAtMs - b.createdAtMs);
}

/** 呼叫 Cloudflare Worker 安全刪除 Cloudinary 原圖檔案 */
async function deleteCloudinaryFiles(publicIds: string[]): Promise<void> {
  const validIds = publicIds.filter((id) => Boolean(id));
  if (validIds.length === 0 || !PHOTO_DELETE_WORKER_URL) return;

  const idToken = await auth?.currentUser?.getIdToken();
  if (!idToken) return;

  const res = await fetch(PHOTO_DELETE_WORKER_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ publicIds: validIds }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`雲端原圖刪除失敗 (${res.status}): ${errText}`);
  }
}

/** 刪除單張照片（同時刪除 Cloudinary 原圖與 Firestore 紀錄） */
export async function deleteSinglePhoto(
  photo: OrienteeringPhotoDoc
): Promise<void> {
  const firestore = requireDb();
  if (photo.cloudinaryPublicId) {
    await deleteCloudinaryFiles([photo.cloudinaryPublicId]);
  }
  await deleteDoc(doc(firestore, PHOTOS_COLLECTION, photo.id));
}

/** 一鍵清空整個活動地圖的所有照片（同時刪除 Cloudinary 原圖與 Firestore 紀錄） */
export async function deleteAllPhotosForMap(mapId: string): Promise<void> {
  const firestore = requireDb();
  const photos = await getPhotosByMap(mapId);
  if (photos.length === 0) return;

  const publicIds = photos
    .map((p) => p.cloudinaryPublicId)
    .filter((id): id is string => Boolean(id));

  if (publicIds.length > 0) {
    await deleteCloudinaryFiles(publicIds);
  }

  await Promise.all(
    photos.map((p) => deleteDoc(doc(firestore, PHOTOS_COLLECTION, p.id)))
  );
}
