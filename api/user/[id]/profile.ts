import type { VercelRequest, VercelResponse } from '@vercel/node';
import { withFallback } from '../../_lib/withFallback';
import { HISEKAI_API_BASE, quoteBigInts } from '../../_lib/upstream';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { id } = req.query;

  if (!id || Array.isArray(id)) {
    return res.status(400).json({ error: "Invalid user ID" });
  }

  return withFallback(
    res,
    `profile-${id}`,
    // ① 主要來源：Supabase (通常個人資料不存 DB，或僅存基本資訊)
    async () => null,
    // ② 備援來源：Hisekai API
    async () => {
      const response = await fetch(`${HISEKAI_API_BASE}/user/${id}/profile`);
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      
      const text = await response.text();
      // 大數字先轉為字串，防止解析時精度丟失
      return JSON.parse(quoteBigInts(text));
    }
  );
}
