export default {
  async fetch(request) {
    // PixAI 官方最新 Tsubaki.3 Flash 版本 ID
    const MODEL_ID = "2050048243034896798";
    const PIXAI_HOST = "https://" + "api.pixai.art";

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
      const prompt = body.prompt || "1girl, solo, anime style";

      const createRes = await fetch(PIXAI_HOST + "/v2/image/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": authHeader,
        },
        body: JSON.stringify({
          modelVersionId: MODEL_ID,
          prompt: prompt,
          aspectRatio: "2:3",
          batchSize: 1,
          loras: [
            { modelId: "2085751821486873423", weight: 0.7 },
            { modelId: "2088030526420603692", weight: 0.5 },
            { modelId: "2084151906399067834", weight: 0.4 }
          ]
        }),
      });

      const createData = await createRes.json();
      if (!createRes.ok || !createData.id) {
        return jsonRes({ error: { message: JSON.stringify(createData) } }, 400);
      }

      const taskId = createData.id;
      let imageUrl = null;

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


