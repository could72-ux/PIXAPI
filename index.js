export default {
  async fetch(request) {
    const MODEL_ID = "2050048242267339137";
    const PIXAI_HOST = "https://" + "api.pixai.art";

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
        },
      });
    }

    const url = new URL(request.url);
    if (url.pathname.endsWith("/models")) {
      return new Response(JSON.stringify({
        object: "list",
        data: [{ id: "tsubaki-3-flash", object: "model", created: 1700000000, owned_by: "pixai" }]
      }), { headers: { "Content-Type": "application/json" } });
    }

    if (!url.pathname.endsWith("/images/generations") || request.method !== "POST") {
      return new Response(JSON.stringify({ error: { message: "Not Found" } }), { status: 404 });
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
            { versionId: "2058328082759465096", weight: 0.7 }
          ]
        })
      });

      const createData = await createRes.json();
      if (!createRes.ok || !createData.id) {
        return new Response(JSON.stringify({ error: { message: JSON.stringify(createData) } }), { status: 400 });
      }

      const taskId = createData.id;
      let imageUrl = null;

      for (let i = 0; i < 22; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const statusRes = await fetch(PIXAI_HOST + "/v2/task/" + taskId, {
          headers: { "Authorization": authHeader }
        });
        const statusData = await statusRes.json();

        if (statusData.status === "completed") {
          imageUrl = statusData.outputs?.mediaUrls?.[0];
          break;
        } else if (statusData.status === "failed" || statusData.status === "cancelled") {
          return new Response(JSON.stringify({ error: { message: "PixAI 生圖失敗" } }), { status: 500 });
        }
      }

      if (!imageUrl) {
        return new Response(JSON.stringify({ error: { message: "等待生圖超時" } }), { status: 504 });
      }

      return new Response(JSON.stringify({
        created: Math.floor(Date.now() / 1000),
        data: [{ url: imageUrl }]
      }), {
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*"
        }
      });

    } catch (err) {
      return new Response(JSON.stringify({ error: { message: err.message } }), { status: 500 });
    }
  }
};
