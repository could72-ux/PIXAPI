export default {
  async fetch(request) {
    const MODEL_ID = "2050048242267339137";
    const PIXAI_HOST = "https://" + "api.pixai.art";

    // 全局允許網頁端跨域訪問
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
          prompt: prompt,
          modelVersionId: MODEL_ID,
          aspectRatio: "2:3",
          batchSize: 1,
          loras: [
            { versionId: "2044126776249352231", weight: 0.8 },
            { versionId: "2044126783165759690", weight: 0.3 },
            { versionId: "2058328082759465096", weight: 0.7 },
          ],
        }),
      });

      const createData = await createRes.json();
      if (!createRes.ok || !createData.id) {
        return jsonRes({ error: { message: "PixAI建立失敗: " + JSON.stringify(createData) } }, 400);
      }

      const taskId = createData.id;
      let imageUrl = null;

      for (let i = 0; i < 25; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const statusRes = await fetch(PIXAI_HOST + "/v2/task/" + taskId, {
          headers: { "Authorization": authHeader },
        });
        const statusData = await statusRes.json();

        if (statusData.status === "completed") {
          imageUrl = statusData.outputs?.mediaUrls?.[0];
          break;
        } else if (statusData.status === "failed" || statusData.status === "cancelled") {
          return jsonRes({ error: { message: "PixAI生圖失敗: " + JSON.stringify(statusData) } }, 500);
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
