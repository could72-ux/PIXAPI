export default {
  async fetch(request) {
    // PixAI 主模型 Version ID（請確認這兩個 LoRA 與此底模的架構相容）
    const MODEL_ID = "2050048243034896798";
    const PIXAI_HOST = "https://api.pixai.art";

    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
    };

    const jsonRes = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    if (url.pathname.endsWith("/models")) {
      return jsonRes({
        object: "list",
        data: [{ id: "tsubaki-3-flash", object: "model", created: 1700000000, owned_by: "pixai" }],
      });
    }

    if (!url.pathname.endsWith("/images/generations") || request.method !== "POST") {
      return jsonRes({ error: { message: "Not Found" } }, 404);
    }

    try {
      const authHeader = request.headers.get("Authorization") || "";
      const body = await request.json();

      // 若呼叫端沒有傳 prompt，預設改用寫實攝影風格
      const prompt = body.prompt || "1girl, solo, photorealistic, raw photo, DSLR, realistic skin texture, natural lighting, depth of field";
      // 負向提示詞，幫助排除動漫與塑膠感
      const negativePrompt = body.negative_prompt || "anime, cartoon, illustration, painting, 3d render, cgi, doll, plastic skin, bad anatomy, bad hands";

      const createRes = await fetch(PIXAI_HOST + "/v2/image/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": authHeader,
        },
        body: JSON.stringify({
          modelVersionId: MODEL_ID,
          prompt: prompt,
          negativePrompt: negativePrompt,
          aspectRatio: "2:3",
          batchSize: 1,
          loras: [
            { modelId: "2085732588445131638", weight: 0.7 },
            { modelId: "2088030525833401117", weight: 0.7 }
          ]
        }),
      });

      const createData = await createRes.json();
      if (!createRes.ok || !createData.id) {
        return jsonRes({ error: { message: JSON.stringify(createData) } }, 400);
      }

      const taskId = createData.id;
      let imageUrl = null;

      // 每 3 秒檢查一次，最多 45 次（總計 135 秒且嚴格低於 50 次連線上限）
      for (let i = 0; i < 45; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const statusRes = await fetch(PIXAI_HOST + "/v2/task/" + taskId, {
          headers: { "Authorization": authHeader },
        });
        const statusData = await statusRes.json();

        if (statusData.status === "completed") {
          imageUrl = statusData.outputs?.mediaUrls?.[0];
          break;
        } else if (statusData.status === "failed" || statusData.status === "cancelled") {
          return jsonRes({ error: { message: "PixAI任務失敗: " + (statusData.message || statusData.status) } }, 500);
        }
      }

      if (!imageUrl) {
        return jsonRes({ error: { message: "等待生圖超時" } }, 504);
      }

      return jsonRes({
        created: Math.floor(Date.now() / 1000),
        data: [{ url: imageUrl }],
      });
    } catch (err) {
      return jsonRes({ error: { message: "Worker錯誤: " + err.message } }, 500);
    }
  },
};
