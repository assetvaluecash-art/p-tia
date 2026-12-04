import middlewareEngine from "./middlewareEngine";

const originalFetch = window.fetch;

window.fetch = async function (url, options = {}) {
    const ctx = {
        url,
        options,
        requiresAuth: true,
        response: null,
        error: null,
        status: null,
        phase: "request",
    };

    await middlewareEngine.run(ctx);

    try {
        const res = await originalFetch(url, options);

        ctx.status = res.status;


        const contentType = res.headers.get("content-type") || "";
        const isStreaming =
            contentType.includes("text/event-stream") || contentType.includes("application/octet-stream");

        if (!isStreaming) {

            try {
                const clonedRes = res.clone();
                ctx.response = await clonedRes.json();
            } catch {
                ctx.response = null;
            }
        } else {

            ctx.response = null;
        }

        if (!res.ok) {
            throw { response: { status: res.status, data: ctx.response } };
        }

        return res;
    } catch (err) {
        ctx.error = err;
        throw err;
    } finally {

        ctx.phase = "response";
        await middlewareEngine.run(ctx);
    }
};
